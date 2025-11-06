import {OpenLibraryService} from '../../../services/OpenLibrary.js';
import {MockHttpClient, MockLogger, createMockHttpError} from '../../../test/utils/mocks.js';
import {HttpResponse} from '../../../utils/models.js';
import openLibraryResponses from '../../../test/fixtures/openLibraryResponses.json' with {type: 'json'};

describe('OpenLibraryService', () => {
  let mockHttpClient: MockHttpClient;
  let mockLogger: MockLogger;
  let service: OpenLibraryService;

  beforeEach(() => {
    mockHttpClient = new MockHttpClient();
    mockLogger = new MockLogger();
    service = new OpenLibraryService(mockHttpClient, mockLogger);
    mockHttpClient.reset();
    mockLogger.clear();
  });

  describe('searchBooks', () => {
    it('should search books successfully', async () => {
      const mockResponse: HttpResponse = {
        statusCode: 200,
        headers: {},
        body: openLibraryResponses.searchResponse,
        duration: 100,
      };

      mockHttpClient.setMockResponse('https://openlibrary.org/search.json?q=hobbit&page=1&limit=10', mockResponse);

      const result = await service.searchBooks('hobbit', 1, 10);

      expect(result.items).toHaveLength(2);
      expect(result.items[0].workId).toBe('OL82563W');
      expect(result.items[0].title).toBe('The Hobbit');
      expect(result.items[0].authors).toEqual(['J. R. R. Tolkien']);
      expect(result.items[0].firstPublishYear).toBe(1937);
      expect(result.page).toBe(1);
      expect(result.limit).toBe(10);
      expect(result.hasMore).toBe(false);
    });

    it('should handle pagination correctly', async () => {
      const mockResponse: HttpResponse = {
        statusCode: 200,
        headers: {},
        body: {
          numFound: 100,
          start: 0,
          docs: Array(10)
            .fill(null)
            .map((_, i) => ({
              key: `/works/OL${i}W`,
              title: `Book ${i}`,
              author_name: ['Author'],
              first_publish_year: 2000 + i,
            })),
        },
        duration: 100,
      };

      mockHttpClient.setMockResponse('https://openlibrary.org/search.json?q=test&page=1&limit=10', mockResponse);

      const result = await service.searchBooks('test', 1, 10);

      expect(result.items).toHaveLength(10);
      expect(result.hasMore).toBe(true);
    });

    it('should normalize workId from key', async () => {
      const mockResponse: HttpResponse = {
        statusCode: 200,
        headers: {},
        body: {
          numFound: 1,
          start: 0,
          docs: [
            {
              key: '/works/OL82563W',
              title: 'Test Book',
              author_name: ['Author'],
            },
          ],
        },
        duration: 100,
      };

      mockHttpClient.setMockResponse('https://openlibrary.org/search.json?q=test&page=1&limit=10', mockResponse);

      const result = await service.searchBooks('test');

      expect(result.items[0].workId).toBe('OL82563W');
    });

    it('should handle empty search results', async () => {
      const mockResponse: HttpResponse = {
        statusCode: 200,
        headers: {},
        body: {
          numFound: 0,
          start: 0,
          docs: [],
        },
        duration: 100,
      };

      mockHttpClient.setMockResponse('https://openlibrary.org/search.json?q=nonexistent&page=1&limit=10', mockResponse);

      const result = await service.searchBooks('nonexistent');

      expect(result.items).toHaveLength(0);
      expect(result.hasMore).toBe(false);
    });

    it('should handle 4xx errors', async () => {
      const error = createMockHttpError(400, 'Bad Request');
      mockHttpClient.setMockError('https://openlibrary.org/search.json?q=test&page=1&limit=10', error);

      await expect(service.searchBooks('test')).rejects.toThrow('Bad Request');
    });

    it('should handle 5xx errors', async () => {
      const error = createMockHttpError(500, 'Internal Server Error');
      mockHttpClient.setMockError('https://openlibrary.org/search.json?q=test&page=1&limit=10', error);

      await expect(service.searchBooks('test')).rejects.toThrow('Internal Server Error');
    });

    it('should trim query string', async () => {
      const mockResponse: HttpResponse = {
        statusCode: 200,
        headers: {},
        body: {numFound: 0, start: 0, docs: []},
        duration: 100,
      };

      mockHttpClient.setMockResponse('https://openlibrary.org/search.json?q=test&page=1&limit=10', mockResponse);

      await service.searchBooks('  test  ');

      const requests = mockHttpClient.getRequestLog();
      expect(requests[0].query?.q).toBe('test');
    });

    it('should throw error for empty query', async () => {
      await expect(service.searchBooks('')).rejects.toThrow('Query parameter is required');
      await expect(service.searchBooks('   ')).rejects.toThrow('Query parameter is required');
    });
  });

  describe('getWorkDetails', () => {
    it('should get work details successfully', async () => {
      const mockResponse: HttpResponse = {
        statusCode: 200,
        headers: {},
        body: openLibraryResponses.workDetailsResponse,
        duration: 100,
      };

      mockHttpClient.setMockResponse('https://openlibrary.org/works/OL82563W.json', mockResponse);

      const result = await service.getWorkDetails('OL82563W');

      expect(result.workId).toBe('OL82563W');
      expect(result.title).toBe('The Hobbit');
      expect(result.description).toContain('Bilbo Baggins');
      expect(result.subjects).toContain('Fantasy fiction');
      expect(result.authors).toEqual(['J. R. R. Tolkien']);
    });

    it('should normalize workId with /works/ prefix', async () => {
      const mockResponse: HttpResponse = {
        statusCode: 200,
        headers: {},
        body: openLibraryResponses.workDetailsResponse,
        duration: 100,
      };

      mockHttpClient.setMockResponse('https://openlibrary.org/works/OL82563W.json', mockResponse);

      await service.getWorkDetails('/works/OL82563W');

      const requests = mockHttpClient.getRequestLog();
      expect(requests[0].url).toContain('/works/OL82563W.json');
    });

    it('should handle string description', async () => {
      const mockResponse: HttpResponse = {
        statusCode: 200,
        headers: {},
        body: {
          title: 'Test Book',
          description: 'Simple string description',
          subjects: [],
          authors: [],
        },
        duration: 100,
      };

      mockHttpClient.setMockResponse('https://openlibrary.org/works/OL123W.json', mockResponse);

      const result = await service.getWorkDetails('OL123W');

      expect(result.description).toBe('Simple string description');
    });

    it('should handle missing description', async () => {
      const mockResponse: HttpResponse = {
        statusCode: 200,
        headers: {},
        body: {
          title: 'Test Book',
          subjects: [],
          authors: [],
        },
        duration: 100,
      };

      mockHttpClient.setMockResponse('https://openlibrary.org/works/OL123W.json', mockResponse);

      const result = await service.getWorkDetails('OL123W');

      expect(result.description).toBeUndefined();
    });

    it('should handle empty authors array', async () => {
      const mockResponse: HttpResponse = {
        statusCode: 200,
        headers: {},
        body: {
          title: 'Test Book',
          subjects: [],
          authors: [],
        },
        duration: 100,
      };

      mockHttpClient.setMockResponse('https://openlibrary.org/works/OL123W.json', mockResponse);

      const result = await service.getWorkDetails('OL123W');

      expect(result.authors).toEqual([]);
    });

    it('should throw error for empty workId', async () => {
      await expect(service.getWorkDetails('')).rejects.toThrow('WorkId parameter is required');
      await expect(service.getWorkDetails('   ')).rejects.toThrow('WorkId parameter is required');
    });

    it('should handle 404 errors', async () => {
      const error = createMockHttpError(404, 'Not Found');
      mockHttpClient.setMockError('https://openlibrary.org/works/OL999999W.json', error);

      await expect(service.getWorkDetails('OL999999W')).rejects.toThrow('Not Found');
    });
  });
});

