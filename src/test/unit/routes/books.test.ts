import {FastifyInstance} from 'fastify';
import {createTestApp, setupTest, teardownTest, cleanupTest} from '../../../test/utils/testHelpers.js';
import {createBookModel} from '../../../models/Book.js';
import {createFavoriteModel} from '../../../models/Favorite.js';
import {Db} from 'mongodb';

describe('Books Routes Integration Tests', () => {
  let app: FastifyInstance;
  let db: Db;
  let bookModel: any;
  let favoriteModel: any;

  beforeAll(async () => {
    const testApp = await createTestApp();
    app = testApp.app;
    db = testApp.db;
    bookModel = await createBookModel(db);
    favoriteModel = await createFavoriteModel(db);
  });

  beforeEach(async () => {
    await setupTest();
  });

  afterEach(async () => {
    await teardownTest();
  });

  afterAll(async () => {
    await cleanupTest();
    await app.close();
  });

  describe('POST /api/books', () => {
    it('should create a new book', async () => {
      const bookData = {
        workId: 'OL82563W',
        title: 'The Hobbit',
        authors: ['J. R. R. Tolkien'],
        firstPublishYear: 1937,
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
    });

    it('should upsert book by workId', async () => {
      const bookData1 = {
        workId: 'OL82563W',
        title: 'The Hobbit',
        authors: ['J. R. R. Tolkien'],
      };

      const bookData2 = {
        workId: 'OL82563W',
        title: 'The Hobbit (Updated)',
        authors: ['J. R. R. Tolkien'],
        firstPublishYear: 1937,
      };

      const response1 = await app.inject({
        method: 'POST',
        url: '/api/books',
        payload: bookData1,
      });
      const response2 = await app.inject({
        method: 'POST',
        url: '/api/books',
        payload: bookData2,
      });

      expect(response1.statusCode).toBe(201);
      expect(response2.statusCode).toBe(201);
      const body2 = JSON.parse(response2.body);
      expect(body2.title).toBe('The Hobbit (Updated)');
      expect(body2.firstPublishYear).toBe(1937);
    });

    it('should return 400 for invalid book data', async () => {
      const invalidData = {
        workId: '',
        title: 'Test',
        authors: [],
      };

      const response = await app.inject({
        method: 'POST',
        url: '/api/books',
        payload: invalidData,
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBeDefined();
    });
  });

  describe('GET /api/books', () => {
    beforeEach(async () => {
      // Create test books
      await bookModel.upsertByWorkId({
        workId: 'OL82563W',
        title: 'The Hobbit',
        authors: ['J. R. R. Tolkien'],
      });
      await bookModel.upsertByWorkId({
        workId: 'OL263319W',
        title: 'The Lord of the Rings',
        authors: ['J. R. R. Tolkien'],
      });
    });

    it('should get paginated list of books', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/books?page=1&limit=10',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.items).toBeDefined();
      expect(body.items.length).toBeGreaterThan(0);
      expect(body.page).toBe(1);
      expect(body.limit).toBe(10);
      expect(body.hasMore).toBeDefined();
    });

    it('should respect pagination parameters', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/books?page=1&limit=1',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.items).toHaveLength(1);
      expect(body.hasMore).toBe(true);
    });
  });

  describe('GET /api/books/:id', () => {
    let bookId: string;

    beforeEach(async () => {
      const book = await bookModel.upsertByWorkId({
        workId: 'OL82563W',
        title: 'The Hobbit',
        authors: ['J. R. R. Tolkien'],
      });
      bookId = (book as any)._id;
    });

    it('should get book by ID', async () => {
      const response = await app.inject({
        method: 'GET',
        url: `/api/books/${bookId}`,
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.id).toBe(bookId);
      expect(body.title).toBe('The Hobbit');
    });

    it('should return 404 for non-existent book', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/books/507f1f77bcf86cd799439011',
      });

      expect(response.statusCode).toBe(404);
      const body = JSON.parse(response.body);
      expect(body.error).toBeDefined();
    });
  });

  describe('POST /api/books/:id/favorites', () => {
    let bookId: string;

    beforeEach(async () => {
      const book = await bookModel.upsertByWorkId({
        workId: 'OL82563W',
        title: 'The Hobbit',
        authors: ['J. R. R. Tolkien'],
      });
      bookId = (book as any)._id;
    });

    it('should create a favorite', async () => {
      const response = await app.inject({
        method: 'POST',
        url: `/api/books/${bookId}/favorites`,
        payload: {
          note: 'My favorite book',
        },
      });

      expect(response.statusCode).toBe(201);
      const body = JSON.parse(response.body);
      expect(body.id).toBeDefined();
      expect(body.bookId).toBe(bookId);
      expect(body.note).toBe('My favorite book');
    });

    it('should return 404 for non-existent book', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/books/507f1f77bcf86cd799439011/favorites',
        payload: {note: 'Test'},
      });

      expect(response.statusCode).toBe(404);
      const body = JSON.parse(response.body);
      expect(body.error).toBeDefined();
    });
  });

  describe('GET /api/favorites', () => {
    let bookId: string;

    beforeEach(async () => {
      const book = await bookModel.upsertByWorkId({
        workId: 'OL82563W',
        title: 'The Hobbit',
        authors: ['J. R. R. Tolkien'],
      });
      bookId = (book as any)._id;

      await favoriteModel.create({
        bookId,
        workId: 'OL82563W',
        note: 'Favorite 1',
      });
      await favoriteModel.create({
        bookId,
        workId: 'OL82563W',
        note: 'Favorite 2',
      });
    });

    it('should get paginated list of favorites with book summary', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/favorites?page=1&limit=10',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.items).toBeDefined();
      expect(body.items.length).toBeGreaterThan(0);
      expect(body.items[0].book).toBeDefined();
      expect(body.items[0].book.title).toBe('The Hobbit');
    });
  });
});

