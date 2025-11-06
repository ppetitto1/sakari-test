import {
  searchBooksQuerySchema,
  paginationQuerySchema,
  createBookBodySchema,
  addFavoriteBodySchema,
  bookIdParamSchema,
  workIdParamSchema,
} from '../../../schemas/requests.js';

describe('Request Schemas', () => {
  describe('searchBooksQuerySchema', () => {
    it('should validate valid search query', () => {
      const result = searchBooksQuerySchema.parse({
        query: 'hobbit',
        page: 1,
        limit: 10,
      });

      expect(result.query).toBe('hobbit');
      expect(result.page).toBe(1);
      expect(result.limit).toBe(10);
    });

    it('should use default values for optional fields', () => {
      const result = searchBooksQuerySchema.parse({
        query: 'test',
      });

      expect(result.page).toBe(1);
      expect(result.limit).toBe(10);
    });

    it('should coerce string numbers to numbers', () => {
      const result = searchBooksQuerySchema.parse({
        query: 'test',
        page: '2',
        limit: '20',
      });

      expect(result.page).toBe(2);
      expect(result.limit).toBe(20);
    });

    it('should reject empty query', () => {
      expect(() => {
        searchBooksQuerySchema.parse({query: ''});
      }).toThrow();
    });

    it('should reject missing query', () => {
      expect(() => {
        searchBooksQuerySchema.parse({});
      }).toThrow();
    });

    it('should reject negative page', () => {
      expect(() => {
        searchBooksQuerySchema.parse({query: 'test', page: -1});
      }).toThrow();
    });

    it('should reject limit over 100', () => {
      expect(() => {
        searchBooksQuerySchema.parse({query: 'test', limit: 101});
      }).toThrow();
    });
  });

  describe('paginationQuerySchema', () => {
    it('should validate valid pagination query', () => {
      const result = paginationQuerySchema.parse({
        page: 2,
        limit: 20,
      });

      expect(result.page).toBe(2);
      expect(result.limit).toBe(20);
    });

    it('should use default values', () => {
      const result = paginationQuerySchema.parse({});

      expect(result.page).toBe(1);
      expect(result.limit).toBe(10);
    });

    it('should coerce string numbers', () => {
      const result = paginationQuerySchema.parse({
        page: '3',
        limit: '30',
      });

      expect(result.page).toBe(3);
      expect(result.limit).toBe(30);
    });
  });

  describe('createBookBodySchema', () => {
    it('should validate valid book data', () => {
      const result = createBookBodySchema.parse({
        workId: 'OL82563W',
        title: 'The Hobbit',
        authors: ['J. R. R. Tolkien'],
        firstPublishYear: 1937,
        description: 'A hobbit adventure',
        subjects: ['Fantasy'],
      });

      expect(result.workId).toBe('OL82563W');
      expect(result.title).toBe('The Hobbit');
      expect(result.authors).toEqual(['J. R. R. Tolkien']);
      expect(result.firstPublishYear).toBe(1937);
    });

    it('should reject empty workId', () => {
      expect(() => {
        createBookBodySchema.parse({
          workId: '',
          title: 'Test',
          authors: ['Author'],
        });
      }).toThrow();
    });

    it('should reject empty authors array', () => {
      expect(() => {
        createBookBodySchema.parse({
          workId: 'OL123W',
          title: 'Test',
          authors: [],
        });
      }).toThrow();
    });

    it('should allow optional fields to be missing', () => {
      const result = createBookBodySchema.parse({
        workId: 'OL123W',
        title: 'Test',
        authors: ['Author'],
      });

      expect(result.firstPublishYear).toBeUndefined();
      expect(result.description).toBeUndefined();
      expect(result.subjects).toBeUndefined();
    });
  });

  describe('addFavoriteBodySchema', () => {
    it('should validate favorite with note', () => {
      const result = addFavoriteBodySchema.parse({
        note: 'My favorite book',
      });

      expect(result.note).toBe('My favorite book');
    });

    it('should allow empty body', () => {
      const result = addFavoriteBodySchema.parse({});

      expect(result.note).toBeUndefined();
    });
  });

  describe('bookIdParamSchema', () => {
    it('should validate book ID', () => {
      const result = bookIdParamSchema.parse({
        id: '507f1f77bcf86cd799439011',
      });

      expect(result.id).toBe('507f1f77bcf86cd799439011');
    });

    it('should reject empty ID', () => {
      expect(() => {
        bookIdParamSchema.parse({id: ''});
      }).toThrow();
    });
  });

  describe('workIdParamSchema', () => {
    it('should validate work ID', () => {
      const result = workIdParamSchema.parse({
        workId: 'OL82563W',
      });

      expect(result.workId).toBe('OL82563W');
    });

    it('should reject empty workId', () => {
      expect(() => {
        workIdParamSchema.parse({workId: ''});
      }).toThrow();
    });
  });
});

