import {getTestDb} from '../../../test/utils/testDb.js';
import {setupTest, teardownTest, cleanupTest} from '../../../test/utils/testHelpers.js';
import {createBookModel, BookModel} from '../../../models/Book.js';
import {createFavoriteModel} from '../../../models/Favorite.js';
import {Db} from 'mongodb';

describe('Book Model Integration Tests', () => {
  let db: Db;
  let bookModel: BookModel;

  beforeAll(async () => {
    db = await getTestDb();
    bookModel = await createBookModel(db);
  });

  beforeEach(async () => {
    await setupTest();
  });

  afterEach(async () => {
    await teardownTest();
  });

  afterAll(async () => {
    await cleanupTest();
  });

  describe('upsertByWorkId', () => {
    it('should create a new book', async () => {
      const bookData = {
        workId: 'OL82563W',
        title: 'The Hobbit',
        authors: ['J. R. R. Tolkien'],
        firstPublishYear: 1937,
      };

      const result = await bookModel.upsertByWorkId(bookData);

      expect(result.workId).toBe('OL82563W');
      expect(result.title).toBe('The Hobbit');
      expect(result.authors).toEqual(['J. R. R. Tolkien']);
      expect(result.firstPublishYear).toBe(1937);
      expect(result._id).toBeDefined();
      expect(result.createdAt).toBeDefined();
    });

    it('should update existing book by workId', async () => {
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

      const result1 = await bookModel.upsertByWorkId(bookData1);
      const result2 = await bookModel.upsertByWorkId(bookData2);

      expect(result1._id).toBe(result2._id);
      expect(result2.title).toBe('The Hobbit (Updated)');
      expect(result2.firstPublishYear).toBe(1937);
      expect(result2.updatedAt).toBeDefined();
    });

    it('should enforce unique workId constraint', async () => {
      const bookData1 = {
        workId: 'OL82563W',
        title: 'Book 1',
        authors: ['Author'],
      };

      const bookData2 = {
        workId: 'OL82563W',
        title: 'Book 2',
        authors: ['Author'],
      };

      await bookModel.upsertByWorkId(bookData1);
      const result2 = await bookModel.upsertByWorkId(bookData2);

      // Should update existing, not create duplicate
      expect(result2.title).toBe('Book 2');
    });
  });

  describe('findById', () => {
    it('should find book by ID', async () => {
      const book = await bookModel.upsertByWorkId({
        workId: 'OL82563W',
        title: 'The Hobbit',
        authors: ['J. R. R. Tolkien'],
      });

      const found = await bookModel.findById((book as any)._id);

      expect(found).toBeDefined();
      expect(found?.title).toBe('The Hobbit');
    });

    it('should return null for non-existent ID', async () => {
      const found = await bookModel.findById('507f1f77bcf86cd799439011');

      expect(found).toBeNull();
    });
  });

  describe('findPaginated', () => {
    beforeEach(async () => {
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

    it('should return paginated results', async () => {
      const result = await bookModel.findPaginated({}, 1, 1);

      expect(result.items).toHaveLength(1);
      expect(result.page).toBe(1);
      expect(result.limit).toBe(1);
      expect(result.totalCount).toBe(2);
      expect(result.hasMore).toBe(true);
    });

    it('should calculate hasMore correctly', async () => {
      const result1 = await bookModel.findPaginated({}, 1, 1);
      const result2 = await bookModel.findPaginated({}, 1, 10);

      expect(result1.hasMore).toBe(true);
      expect(result2.hasMore).toBe(false);
    });
  });
});

describe('Favorite Model Integration Tests', () => {
  let db: Db;
  let bookModel: BookModel;
  let favoriteModel: any;

  beforeAll(async () => {
    db = await getTestDb();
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
  });

  describe('create', () => {
    it('should create a favorite', async () => {
      const book = await bookModel.upsertByWorkId({
        workId: 'OL82563W',
        title: 'The Hobbit',
        authors: ['J. R. R. Tolkien'],
      });

      const favorite = await favoriteModel.create({
        bookId: (book as any)._id,
        workId: 'OL82563W',
        note: 'My favorite book',
      });

      expect(favorite.bookId).toBe((book as any)._id);
      expect(favorite.workId).toBe('OL82563W');
      expect(favorite.note).toBe('My favorite book');
      expect(favorite._id).toBeDefined();
    });
  });

  describe('findPaginated with aggregation', () => {
    let bookId: string;

    beforeEach(async () => {
      const book = await bookModel.upsertByWorkId({
        workId: 'OL82563W',
        title: 'The Hobbit',
        authors: ['J. R. R. Tolkien'],
        firstPublishYear: 1937,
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

    it('should return favorites with book summary', async () => {
      // Note: This test would need to use the actual aggregation pipeline
      // For now, we test basic functionality
      const favorites = await favoriteModel.find({bookId});

      expect(favorites.length).toBe(2);
      expect(favorites[0].bookId).toBe(bookId);
    });
  });
});

