import {FastifyInstance} from 'fastify';
import {createTestApp, setupTest, teardownTest, cleanupTest} from '../utils/testHelpers.js';

describe('Full Integration Tests', () => {
  let app: FastifyInstance;
  let createdBookId: string;
  let createdFavoriteId: string;

  beforeAll(async () => {
    const testApp = await createTestApp();
    app = testApp.app;
  });

  beforeEach(async () => {
    await setupTest();
    // Reset shared state variables since database is cleared
    createdBookId = undefined as any;
    createdFavoriteId = undefined as any;
  });

  afterEach(async () => {
    await teardownTest();
  });

  afterAll(async () => {
    await cleanupTest();
    await app.close();
  });

  describe('Health Check', () => {
    it('should return server status', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.status).toBe('ok');
      expect(body.message).toContain('running');
    });
  });

  describe('Search Books', () => {
    it('should search books via OpenLibrary API', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/search?query=hobbit&page=1&limit=5',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.items).toBeDefined();
      expect(Array.isArray(body.items)).toBe(true);
      expect(body.page).toBe(1);
      expect(body.limit).toBe(5);
      expect(body.hasMore).toBeDefined();

      // Verify structure if we got results
      if (body.items.length > 0) {
        expect(body.items[0]).toHaveProperty('workId');
        expect(body.items[0]).toHaveProperty('title');
        expect(body.items[0]).toHaveProperty('authors');
      }
    }, 15000); // Longer timeout for external API
  });

  describe('Get Work Details', () => {
    it('should get work details from OpenLibrary API', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/works/OL82563W',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.workId).toBe('OL82563W');
      expect(body.title).toBeDefined();
      expect(body.authors).toBeDefined();
      expect(Array.isArray(body.authors)).toBe(true);
    }, 15000); // Longer timeout for external API
  });

  describe('Create and Manage Books', () => {
    it('should create a new book', async () => {
      const bookData = {
        workId: 'OL82563W',
        title: 'The Hobbit',
        authors: ['J. R. R. Tolkien'],
        firstPublishYear: 1937,
        description: 'A hobbit goes on an adventure',
        subjects: ['Fantasy', 'Adventure'],
      };

      const response = await app.inject({
        method: 'POST',
        url: '/api/books',
        payload: bookData,
      });

      expect(response.statusCode).toBe(201);
      const body = JSON.parse(response.body);
      expect(body.id).toBeDefined();
      expect(body.workId).toBe('OL82563W');
      expect(body.title).toBe('The Hobbit');
      expect(body.authors).toEqual(['J. R. R. Tolkien']);
      expect(body.firstPublishYear).toBe(1937);

      createdBookId = body.id;
    });

    it('should get paginated list of books', async () => {
      // Create a second book first
      await app.inject({
        method: 'POST',
        url: '/api/books',
        payload: {
          workId: 'OL263319W',
          title: 'The Lord of the Rings',
          authors: ['J. R. R. Tolkien'],
        },
      });

      const response = await app.inject({
        method: 'GET',
        url: '/api/books?page=1&limit=10',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.items).toBeDefined();
      expect(Array.isArray(body.items)).toBe(true);
      expect(body.items.length).toBeGreaterThan(0);
      expect(body.page).toBe(1);
      expect(body.limit).toBe(10);
      expect(body.hasMore).toBeDefined();
      expect(body.totalCount).toBeDefined();
    });

    it('should get book by ID', async () => {
      // Ensure we have a book ID
      if (!createdBookId) {
        const createResponse = await app.inject({
          method: 'POST',
          url: '/api/books',
          payload: {
            workId: 'OL82563W',
            title: 'The Hobbit',
            authors: ['J. R. R. Tolkien'],
          },
        });
        createdBookId = JSON.parse(createResponse.body).id;
      }

      const response = await app.inject({
        method: 'GET',
        url: `/api/books/${createdBookId}`,
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.id).toBe(createdBookId);
      expect(body.title).toBe('The Hobbit');
      expect(body.workId).toBe('OL82563W');
      expect(body.authors).toEqual(['J. R. R. Tolkien']);
    });

    it('should get book by workId', async () => {
      // Ensure we have a book
      if (!createdBookId) {
        const createResponse = await app.inject({
          method: 'POST',
          url: '/api/books',
          payload: {
            workId: 'OL82563W',
            title: 'The Hobbit',
            authors: ['J. R. R. Tolkien'],
          },
        });
        createdBookId = JSON.parse(createResponse.body).id;
      }

      // Get book using workId instead of MongoDB ObjectId
      const response = await app.inject({
        method: 'GET',
        url: '/api/books/OL82563W',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.id).toBe(createdBookId);
      expect(body.title).toBe('The Hobbit');
      expect(body.workId).toBe('OL82563W');
      expect(body.authors).toEqual(['J. R. R. Tolkien']);
    });
  });

  describe('Favorites', () => {
    it('should add a book to favorites', async () => {
      // Ensure we have a book ID
      if (!createdBookId) {
        const createResponse = await app.inject({
          method: 'POST',
          url: '/api/books',
          payload: {
            workId: 'OL82563W',
            title: 'The Hobbit',
            authors: ['J. R. R. Tolkien'],
          },
        });
        createdBookId = JSON.parse(createResponse.body).id;
      }

      const response = await app.inject({
        method: 'POST',
        url: `/api/books/${createdBookId}/favorites`,
        payload: {
          note: 'One of my favorite fantasy books!',
        },
      });

      expect(response.statusCode).toBe(201);
      const body = JSON.parse(response.body);
      expect(body.id).toBeDefined();
      expect(body.bookId).toBe(createdBookId);
      expect(body.workId).toBe('OL82563W');
      expect(body.note).toBe('One of my favorite fantasy books!');

      createdFavoriteId = body.id;
    });

    it('should get paginated list of favorites with book summaries', async () => {
      // Ensure we have a favorite
      if (!createdFavoriteId) {
        if (!createdBookId) {
          const createResponse = await app.inject({
            method: 'POST',
            url: '/api/books',
            payload: {
              workId: 'OL82563W',
              title: 'The Hobbit',
              authors: ['J. R. R. Tolkien'],
            },
          });
          createdBookId = JSON.parse(createResponse.body).id;
        }

        const favoriteResponse = await app.inject({
          method: 'POST',
          url: `/api/books/${createdBookId}/favorites`,
          payload: {
            note: 'Test favorite',
          },
        });
        createdFavoriteId = JSON.parse(favoriteResponse.body).id;
      }

      const response = await app.inject({
        method: 'GET',
        url: '/api/favorites?page=1&limit=10',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.items).toBeDefined();
      expect(Array.isArray(body.items)).toBe(true);
      expect(body.items.length).toBeGreaterThan(0);
      expect(body.page).toBe(1);
      expect(body.limit).toBe(10);

      // Verify favorite includes book summary
      if (body.items.length > 0) {
        expect(body.items[0]).toHaveProperty('book');
        expect(body.items[0].book).toHaveProperty('title');
        expect(body.items[0].book).toHaveProperty('authors');
        expect(body.items[0]).toHaveProperty('note');
      }
    });
  });

  describe('End-to-End Workflow', () => {
    it('should complete full workflow: search -> create -> favorite -> list', async () => {
      // 1. Search for a book (use a well-known work ID if search fails)
      const searchResponse = await app.inject({
        method: 'GET',
        url: '/api/search?query=tolkien&page=1&limit=1',
      });
      expect(searchResponse.statusCode).toBe(200);
      const searchBody = JSON.parse(searchResponse.body);

      // Use a known work ID if search returns no results
      let workId = 'OL82563W'; // The Hobbit
      if (searchBody.items.length > 0) {
        workId = searchBody.items[0].workId;
      }

      // 2. Get work details
      const workResponse = await app.inject({
        method: 'GET',
        url: `/api/works/${workId}`,
      });
      expect(workResponse.statusCode).toBe(200);
      const workBody = JSON.parse(workResponse.body);
      expect(workBody.workId).toBe(workId);

      // 3. Create book in database
      // Ensure we have at least one author (required by schema)
      const authors = workBody.authors && workBody.authors.length > 0 ? workBody.authors : ['Unknown Author'];

      const createResponse = await app.inject({
        method: 'POST',
        url: '/api/books',
        payload: {
          workId: workBody.workId,
          title: workBody.title,
          authors: authors,
          firstPublishYear: workBody.firstPublishYear,
          description: workBody.description,
        },
      });
      expect(createResponse.statusCode).toBe(201);
      const bookBody = JSON.parse(createResponse.body);
      const bookId = bookBody.id;

      // 4. Add to favorites
      const favoriteResponse = await app.inject({
        method: 'POST',
        url: `/api/books/${bookId}/favorites`,
        payload: {
          note: 'Found via search and added to favorites',
        },
      });
      expect(favoriteResponse.statusCode).toBe(201);

      // 5. Get favorites list
      const favoritesResponse = await app.inject({
        method: 'GET',
        url: '/api/favorites',
      });
      expect(favoritesResponse.statusCode).toBe(200);
      const favoritesBody = JSON.parse(favoritesResponse.body);
      expect(favoritesBody.items.length).toBeGreaterThan(0);

      // Verify the favorite we just created is in the list
      const ourFavorite = favoritesBody.items.find((fav: any) => fav.bookId === bookId && fav.note === 'Found via search and added to favorites');
      expect(ourFavorite).toBeDefined();
      expect(ourFavorite.book.title).toBe(workBody.title);
    }, 20000); // Longer timeout for full workflow
  });
});
