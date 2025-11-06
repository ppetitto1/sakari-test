import {HttpClient} from '../utils/httpClient.js';
import {HttpRequest, RealAny} from '../utils/models.js';
import {Logger} from '../utils/logger.js';
import {env} from '../config.js';
import {
  OpenLibraryAuthor,
  OpenLibrarySearchResponse,
  OpenLibraryWorkResponse,
  SearchResponse,
  SearchResultItem,
  WorkDetailsResponse,
} from './olModels.js';
import {getCachedWorkDetails, setCachedWorkDetails} from '../utils/cache.js';

/**
 * Service class for interacting with OpenLibrary API
 */
export class OpenLibraryService {
  private httpClient: HttpClient;
  private logger: Logger;
  private baseUrl: string;

  constructor(httpClient: HttpClient, logger: Logger) {
    this.httpClient = httpClient;
    this.logger = logger;
    this.baseUrl = env.OPENLIBRARY_BASE_URL;
  }

  /**
   * Search books via OpenLibrary API
   * @param query - Search query string
   * @param page - Page number (1-indexed)
   * @param limit - Number of results per page
   * @returns Normalized search results
   */
  async searchBooks(query: string, page: number = 1, limit: number = 10): Promise<SearchResponse> {
    if (!query || query.trim().length === 0) {
      throw new Error('Query parameter is required');
    }

    const url = `${this.baseUrl}/search.json`;
    const request: HttpRequest = {
      url,
      method: 'GET',
      query: {
        q: query.trim(),
        page: page.toString(),
        limit: limit.toString(),
      },
      timeout: env.HTTP_TIMEOUT_MS,
      retryAttempts: env.HTTP_RETRY_MAX_ATTEMPTS,
    };

    try {
      const startTime = Date.now();
      this.logger.debug(`Searching OpenLibrary: query="${query}", page=${page}, limit=${limit}`);
      const response = await this.httpClient.get(request);
      const duration = Date.now() - startTime;
      const data = response.body as OpenLibrarySearchResponse;

      this.logger.debug(
        `OpenLibrary search completed in ${duration}ms - query="${query}", page=${page}, limit=${limit}, found=${data.numFound || 0} results`,
      );

      return this.normalizeSearchResults(data, page, limit);
    } catch (error: RealAny) {
      const errorMessage = `Failed to search OpenLibrary API: ${error.message}`;
      this.logger.error(errorMessage, error);

      // Re-throw with status code preserved
      const httpError = error as Error & {statusCode?: number; response?: {status?: number}};
      httpError.statusCode = httpError.statusCode || httpError.response?.status || 500;
      throw httpError;
    }
  }

  /**
   * Get work details from OpenLibrary API (with caching)
   * @param workId - OpenLibrary work ID (e.g., "OL82563W")
   * @returns Normalized work details
   */
  async getWorkDetails(workId: string): Promise<WorkDetailsResponse> {
    if (!workId || workId.trim().length === 0) {
      throw new Error('WorkId parameter is required');
    }

    // Ensure workId is in correct format (with or without /works/ prefix)
    const normalizedWorkId = this.normalizeWorkId(workId);

    // Check cache first
    const cached = getCachedWorkDetails(normalizedWorkId);
    if (cached) {
      this.logger.debug(`Cache hit for work details: workId="${workId}"`);
      return cached;
    }

    // Cache miss - fetch from API
    const url = `${this.baseUrl}/works/${normalizedWorkId}.json`;

    const request: HttpRequest = {
      url,
      method: 'GET',
      timeout: env.HTTP_TIMEOUT_MS,
      retryAttempts: env.HTTP_RETRY_MAX_ATTEMPTS,
    };

    try {
      const startTime = Date.now();
      this.logger.debug(`Fetching work details from OpenLibrary: workId="${workId}"`);
      const response = await this.httpClient.get(request);
      const duration = Date.now() - startTime;
      const data = response.body as OpenLibraryWorkResponse;

      this.logger.debug(`OpenLibrary work details fetched in ${duration}ms - workId="${workId}", title="${data.title || 'Unknown'}"`);

      const normalized = this.normalizeWorkDetails(data, normalizedWorkId);

      // Store in cache
      setCachedWorkDetails(normalizedWorkId, normalized);

      return normalized;
    } catch (error: RealAny) {
      const errorMessage = `Failed to fetch work details from OpenLibrary API: ${error.message}`;
      this.logger.error(errorMessage, error);

      // Re-throw with status code preserved
      const httpError = error as Error & {statusCode?: number; response?: {status?: number}};
      httpError.statusCode = httpError.statusCode || httpError.response?.status || 500;
      throw httpError;
    }
  }

  /**
   * Normalize search results from OpenLibrary API response
   */
  private normalizeSearchResults(response: OpenLibrarySearchResponse, page: number, limit: number): SearchResponse {
    const items: SearchResultItem[] = (response.docs || []).map((doc) => ({
      workId: this.extractWorkIdFromKey(doc.key),
      title: doc.title || 'Unknown Title',
      authors: this.extractAuthors(doc.author_name),
      firstPublishYear: doc.first_publish_year,
    }));

    const totalFound = response.numFound || 0;
    const start = response.start || 0;
    const returned = items.length;
    const hasMore = start + returned < totalFound;

    return {
      items,
      page,
      limit,
      hasMore,
    };
  }

  /**
   * Normalize work details from OpenLibrary API response
   */
  private normalizeWorkDetails(response: OpenLibraryWorkResponse, workId: string): WorkDetailsResponse {
    // Extract description (can be string or object with type/value)
    let description: string | undefined;
    if (typeof response.description === 'string') {
      description = response.description;
    } else if (response.description && typeof response.description === 'object' && 'value' in response.description) {
      description = response.description.value;
    }

    // Extract subjects
    const subjects = Array.isArray(response.subjects) ? response.subjects : [];

    // Extract authors
    const authors = this.extractAuthorsFromWork(response.authors);

    return {
      workId,
      title: response.title || 'Unknown Title',
      description,
      subjects,
      authors,
      firstPublishYear: response.first_publish_year,
    };
  }

  /**
   * Extract work ID from OpenLibrary key
   * Examples: "/works/OL82563W" -> "OL82563W", "OL82563W" -> "OL82563W"
   */
  private extractWorkIdFromKey(key: string): string {
    if (!key) {
      return '';
    }

    // Remove leading slash and "works/" prefix if present
    const cleaned = key.replace(/^\/works\//, '').replace(/^\//, '');
    return cleaned;
  }

  /**
   * Extract authors from various formats
   */
  private extractAuthors(authorNames?: string[]): string[] {
    if (!authorNames || !Array.isArray(authorNames)) {
      return [];
    }

    return authorNames.filter((name) => name && name.trim().length > 0);
  }

  /**
   * Extract authors from work response (handles author objects)
   */
  private extractAuthorsFromWork(authors?: OpenLibraryAuthor[]): string[] {
    if (!authors || !Array.isArray(authors)) {
      return [];
    }

    return authors
      .map((author) => {
        // Author can be an object with a name property
        if (author.name) {
          return author.name;
        }
        // Or it might be a key that needs to be resolved (we'll just return empty for now)
        // In a real implementation, you might want to fetch author details
        return null;
      })
      .filter((name): name is string => name !== null && name.trim().length > 0);
  }

  /**
   * Normalize work ID (remove /works/ prefix if present)
   */
  private normalizeWorkId(workId: string): string {
    return this.extractWorkIdFromKey(workId);
  }
}
