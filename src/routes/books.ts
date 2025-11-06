import {FastifyInstance} from 'fastify';
import {addFavorite, createBook, getBookById, getBooks, getFavorites, getWorkDetails, searchBooks} from '../controllers/bookController.js';
import {createBookModel} from '../models/Book.js';
import {createFavoriteModel} from '../models/Favorite.js';
import {OpenLibraryService} from '../services/OpenLibrary.js';
import {HttpClient} from '../utils/httpClient.js';
import {ConsoleLogger} from '../utils/logger.js';
import {env} from '../config.js';
import {Db} from 'mongodb';
import rateLimit from '@fastify/rate-limit';
import {publicRouteRateLimitConfig} from '../plugins/security.js';
import {apiKeyAuth} from '../middleware/auth.js';

/**
 * Register book-related routes
 */
export async function bookRoutes(fastify: FastifyInstance, db: Db) {
  // Initialize dependencies
  const logger = new ConsoleLogger();
  const httpClient = new HttpClient(
    {
      baseUrl: env.OPENLIBRARY_BASE_URL,
      timeout: env.HTTP_TIMEOUT_MS,
      retryAttempts: env.HTTP_RETRY_MAX_ATTEMPTS,
    },
    logger,
  );
  const openLibraryService = new OpenLibraryService(httpClient, logger);
  const bookModel = await createBookModel(db);
  const favoriteModel = await createFavoriteModel(db);

  // Register rate limit for public routes (search, works) with higher limits
  // This overrides the global rate limit for these specific routes
  await fastify.register(async function publicRoutes(fastify) {
    await fastify.register(rateLimit, publicRouteRateLimitConfig);

    // Search books via OpenLibrary API (public route with higher rate limit)
    fastify.get(
      '/api/search',
      {
        schema: {
          tags: ['Search'],
          description: 'Search books via OpenLibrary API',
          querystring: {
            type: 'object',
            properties: {
              query: {type: 'string', minLength: 1, description: 'Search query string'},
              page: {type: 'integer', minimum: 1, default: 1, description: 'Page number (1-indexed)'},
              limit: {type: 'integer', minimum: 1, maximum: 100, default: 10, description: 'Number of results per page'},
            },
            required: ['query'],
          },
          response: {
            200: {
              type: 'object',
              properties: {
                items: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      workId: {type: 'string'},
                      title: {type: 'string'},
                      authors: {type: 'array', items: {type: 'string'}},
                      firstPublishYear: {type: 'integer'},
                    },
                  },
                },
                page: {type: 'integer'},
                limit: {type: 'integer'},
                hasMore: {type: 'boolean'},
              },
            },
          },
        },
      },
      async (request, reply) => {
        return searchBooks(request as any, reply, openLibraryService);
      },
    );

    // Get work details from OpenLibrary API (public route with higher rate limit)
    fastify.get(
      '/api/works/:workId',
      {
        schema: {
          tags: ['Works'],
          description: 'Get detailed work information from OpenLibrary API',
          params: {
            type: 'object',
            properties: {
              workId: {type: 'string', minLength: 1, description: 'OpenLibrary work ID (e.g., "OL82563W")'},
            },
            required: ['workId'],
          },
          response: {
            200: {
              type: 'object',
              properties: {
                workId: {type: 'string'},
                title: {type: 'string'},
                description: {type: 'string'},
                subjects: {type: 'array', items: {type: 'string'}},
                authors: {type: 'array', items: {type: 'string'}},
                firstPublishYear: {type: 'integer'},
              },
            },
          },
        },
      },
      async (request, reply) => {
        return getWorkDetails(request as any, reply, openLibraryService);
      },
    );
  });

  // Create or update a book (upsert by workId) - Protected endpoint
  fastify.post(
    '/api/books',
    {
      preHandler: [apiKeyAuth],
      schema: {
        tags: ['Books'],
        description: 'Create or update a book in the database (upsert by workId). Requires API key authentication.',
        security: [{apiKey: []}],
        body: {
          type: 'object',
          properties: {
            workId: {type: 'string', minLength: 1, description: 'OpenLibrary work ID'},
            title: {type: 'string', minLength: 1, description: 'Book title'},
            authors: {type: 'array', items: {type: 'string'}, minItems: 1, description: 'List of author names'},
            firstPublishYear: {type: 'integer', minimum: 1, description: 'First publication year'},
            description: {type: 'string', description: 'Book description'},
            subjects: {type: 'array', items: {type: 'string'}, description: 'List of subject tags'},
          },
          required: ['workId', 'title', 'authors'],
        },
        response: {
          201: {
            type: 'object',
            properties: {
              id: {type: 'string', description: 'MongoDB document ID'},
              workId: {type: 'string'},
              title: {type: 'string'},
              authors: {type: 'array', items: {type: 'string'}},
              firstPublishYear: {type: 'integer'},
              description: {type: 'string'},
              subjects: {type: 'array', items: {type: 'string'}},
              createdAt: {type: 'string', format: 'date-time'},
              updatedAt: {type: 'string', format: 'date-time'},
            },
          },
          401: {
            type: 'object',
            properties: {
              error: {
                type: 'object',
                properties: {
                  code: {type: 'string'},
                  message: {type: 'string'},
                },
              },
            },
          },
        },
      },
    },
    async (request, reply) => {
      return createBook(request as any, reply, bookModel);
    },
  );

  // Get paginated list of books
  fastify.get(
    '/api/books',
    {
      schema: {
        tags: ['Books'],
        description: 'Get paginated list of books from the database',
        querystring: {
          type: 'object',
          properties: {
            page: {type: 'integer', minimum: 1, default: 1, description: 'Page number (1-indexed)'},
            limit: {type: 'integer', minimum: 1, maximum: 100, default: 10, description: 'Number of results per page'},
          },
        },
        response: {
          200: {
            type: 'object',
            properties: {
              items: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: {type: 'string'},
                    workId: {type: 'string'},
                    title: {type: 'string'},
                    authors: {type: 'array', items: {type: 'string'}},
                    firstPublishYear: {type: 'integer'},
                    description: {type: 'string'},
                    subjects: {type: 'array', items: {type: 'string'}},
                    createdAt: {type: 'string', format: 'date-time'},
                    updatedAt: {type: 'string', format: 'date-time'},
                  },
                },
              },
              page: {type: 'integer'},
              limit: {type: 'integer'},
              totalCount: {type: 'integer'},
              hasMore: {type: 'boolean'},
            },
          },
        },
      },
    },
    async (request, reply) => {
      return getBooks(request as any, reply, bookModel);
    },
  );

  // Get book by ID
  fastify.get(
    '/api/books/:id',
    {
      schema: {
        tags: ['Books'],
        description: 'Get a book by ID (supports both MongoDB _id and workId)',
        params: {
          type: 'object',
          properties: {
            id: {type: 'string', minLength: 1, description: 'Book ID (MongoDB _id or workId)'},
          },
          required: ['id'],
        },
        response: {
          200: {
            type: 'object',
            properties: {
              id: {type: 'string'},
              workId: {type: 'string'},
              title: {type: 'string'},
              authors: {type: 'array', items: {type: 'string'}},
              firstPublishYear: {type: 'integer'},
              description: {type: 'string'},
              subjects: {type: 'array', items: {type: 'string'}},
              createdAt: {type: 'string', format: 'date-time'},
              updatedAt: {type: 'string', format: 'date-time'},
            },
          },
          404: {
            type: 'object',
            properties: {
              error: {
                type: 'object',
                properties: {
                  code: {type: 'string'},
                  message: {type: 'string'},
                },
              },
            },
          },
        },
      },
    },
    async (request, reply) => {
      return getBookById(request as any, reply, bookModel);
    },
  );

  // Add favorite for a book - Protected endpoint
  fastify.post(
    '/api/books/:id/favorites',
    {
      preHandler: [apiKeyAuth],
      schema: {
        tags: ['Favorites'],
        description: 'Add a favorite for a book. Requires API key authentication.',
        security: [{apiKey: []}],
        params: {
          type: 'object',
          properties: {
            id: {type: 'string', minLength: 1, description: 'Book ID (MongoDB _id or workId)'},
          },
          required: ['id'],
        },
        body: {
          type: 'object',
          properties: {
            note: {type: 'string', description: 'Optional note about the favorite'},
          },
        },
        response: {
          201: {
            type: 'object',
            properties: {
              id: {type: 'string', description: 'Favorite ID'},
              bookId: {type: 'string', description: 'Book ID'},
              workId: {type: 'string'},
              note: {type: 'string'},
              createdAt: {type: 'string', format: 'date-time'},
              updatedAt: {type: 'string', format: 'date-time'},
            },
          },
          401: {
            type: 'object',
            properties: {
              error: {
                type: 'object',
                properties: {
                  code: {type: 'string'},
                  message: {type: 'string'},
                },
              },
            },
          },
          404: {
            type: 'object',
            properties: {
              error: {
                type: 'object',
                properties: {
                  code: {type: 'string'},
                  message: {type: 'string'},
                },
              },
            },
          },
        },
      },
    },
    async (request, reply) => {
      return addFavorite(request as any, reply, bookModel, favoriteModel);
    },
  );

  // Get paginated list of favorites with book summary
  fastify.get(
    '/api/favorites',
    {
      schema: {
        tags: ['Favorites'],
        description: 'Get paginated list of favorites with book summary',
        querystring: {
          type: 'object',
          properties: {
            page: {type: 'integer', minimum: 1, default: 1, description: 'Page number (1-indexed)'},
            limit: {type: 'integer', minimum: 1, maximum: 100, default: 10, description: 'Number of results per page'},
          },
        },
        response: {
          200: {
            type: 'object',
            properties: {
              items: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: {type: 'string'},
                    bookId: {type: 'string'},
                    workId: {type: 'string'},
                    note: {type: 'string'},
                    createdAt: {type: 'string', format: 'date-time'},
                    book: {
                      type: 'object',
                      properties: {
                        title: {type: 'string'},
                        authors: {type: 'array', items: {type: 'string'}},
                        firstPublishYear: {type: 'integer'},
                      },
                    },
                  },
                },
              },
              page: {type: 'integer'},
              limit: {type: 'integer'},
              hasMore: {type: 'boolean'},
            },
          },
        },
      },
    },
    async (request, reply) => {
      return getFavorites(request as any, reply, favoriteModel);
    },
  );
}
