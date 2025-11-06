/**
 * Normalized search result item
 */
export interface SearchResultItem {
  workId: string;
  title: string;
  authors: string[];
  firstPublishYear?: number;
}

/**
 * Normalized search response
 */
export interface SearchResponse {
  items: SearchResultItem[];
  page: number;
  limit: number;
  hasMore: boolean;
}

/**
 * Normalized work details response
 */
export interface WorkDetailsResponse {
  workId: string;
  title: string;
  description?: string;
  subjects: string[];
  authors: string[];
  firstPublishYear?: number;
}

/**
 * OpenLibrary API response types
 */
export interface OpenLibrarySearchDoc {
  key: string;
  title: string;
  author_name?: string[];
  first_publish_year?: number;
}

export interface OpenLibrarySearchResponse {
  numFound: number;
  start: number;
  docs: OpenLibrarySearchDoc[];
}

export interface OpenLibraryAuthor {
  author?: {
    key: string;
  };
  key?: string;
  name?: string;
}

export interface OpenLibraryWorkResponse {
  key: string;
  title: string;
  description?: string | {type: string; value: string};
  subjects?: string[];
  authors?: OpenLibraryAuthor[];
  first_publish_year?: number;
}
