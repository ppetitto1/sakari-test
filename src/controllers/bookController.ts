import {FastifyRequest, FastifyReply} from 'fastify';
import {OpenLibraryService} from '../services/OpenLibrary.js';
import {Model} from '../models/Model.js';
import {bookSchema} from '../schemas/book.js';
import {favoriteSchema} from '../schemas/favorite.js';
import {
  addFavoriteBodySchema,
  bookIdParamSchema,
  createBookBodySchema,
  paginationQuerySchema,
  searchBooksQuerySchema,
  workIdParamSchema,
} from '../schemas/requests.js';
import {z} from 'zod';
import {ObjectId} from 'mongodb';

type BookModel = Model<typeof bookSchema> & {
  upsertByWorkId: (data: z.input<typeof bookSchema>) => Promise<z.output<typeof bookSchema>>;
};

type FavoriteModel = Model<typeof favoriteSchema>;

/**
 * Transform MongoDB document to API response format (_id -> id)
 */
function transformBookToResponse(book: z.output<typeof bookSchema>): any {
  const {_id, ...rest} = book as any;
  return {
    ...rest,
    id: _id,
  };
}

/**
 * Transform favorite document to API response format
 */
function transformFavoriteToResponse(favorite: z.output<typeof favoriteSchema>): any {
  const {_id, bookId, ...rest} = favorite as any;
  return {
    ...rest,
    id: _id,
    bookId: typeof bookId === 'string' ? bookId : bookId?.toString() || bookId,
  };
}

/**
 * Check if a string is a valid MongoDB ObjectId
 */
function isValidObjectId(id: string): boolean {
  return ObjectId.isValid(id) && id.length === 24 && /^[0-9a-fA-F]{24}$/.test(id);
}

/**
 * Find a book by either MongoDB _id or workId
 */
async function findBookByIdOrWorkId(bookModel: BookModel, id: string): Promise<z.output<typeof bookSchema> | null> {
  // Try to find by MongoDB _id if it looks like a valid ObjectId
  if (isValidObjectId(id)) {
    try {
      const book = await bookModel.findById(id);
      if (book) {
        return book;
      }
    } catch (error) {
      // If ObjectId conversion fails, fall through to workId lookup
    }
  }

  // Try to find by workId
  const collection = bookModel.getCollection();
  const doc = await collection.findOne({workId: id});
  if (!doc) return null;
  return bookModel.parseDocument(doc);
}

/**
 * Search books via OpenLibrary API
 */
export async function searchBooks(
  request: FastifyRequest<{Querystring: z.infer<typeof searchBooksQuerySchema>}>,
  reply: FastifyReply,
  openLibraryService: OpenLibraryService,
) {
  const query = searchBooksQuerySchema.parse(request.query);
  const result = await openLibraryService.searchBooks(query.query, query.page || 1, query.limit || 10);
  return reply.code(200).send(result);
}

/**
 * Get work details from OpenLibrary API
 */
export async function getWorkDetails(
  request: FastifyRequest<{Params: z.infer<typeof workIdParamSchema>}>,
  reply: FastifyReply,
  openLibraryService: OpenLibraryService,
) {
  const params = workIdParamSchema.parse(request.params);
  const result = await openLibraryService.getWorkDetails(params.workId);

  // Add cache headers
  reply.header('Cache-Control', 'public, max-age=3600');

  return reply.code(200).send(result);
}

/**
 * Create or update a book (upsert by workId)
 */
export async function createBook(request: FastifyRequest<{Body: z.infer<typeof createBookBodySchema>}>, reply: FastifyReply, bookModel: BookModel) {
  const body = createBookBodySchema.parse(request.body);
  const book = await bookModel.upsertByWorkId(body);
  const response = transformBookToResponse(book);
  return reply.code(201).send(response);
}

/**
 * Get paginated list of books
 */
export async function getBooks(
  request: FastifyRequest<{Querystring: z.infer<typeof paginationQuerySchema>}>,
  reply: FastifyReply,
  bookModel: BookModel,
) {
  const query = paginationQuerySchema.parse(request.query);
  const page = query.page || 1;
  const limit = query.limit || 10;

  // Use pagination helper method
  const result = await bookModel.findPaginated({}, page, limit);

  const items = result.items.map((book) => transformBookToResponse(book));

  return reply.code(200).send({
    items,
    page: result.page,
    limit: result.limit,
    totalCount: result.totalCount,
    hasMore: result.hasMore,
  });
}

/**
 * Get book by ID (supports both MongoDB _id and workId)
 */
export async function getBookById(request: FastifyRequest<{Params: z.infer<typeof bookIdParamSchema>}>, reply: FastifyReply, bookModel: BookModel) {
  const params = bookIdParamSchema.parse(request.params);
  const book = await findBookByIdOrWorkId(bookModel, params.id);

  if (!book) {
    return reply.code(404).send({
      error: {
        code: 'NotFound',
        message: 'Book not found',
      },
    });
  }

  const response = transformBookToResponse(book);
  return reply.code(200).send(response);
}

/**
 * Add favorite for a book
 */
export async function addFavorite(
  request: FastifyRequest<{
    Params: z.infer<typeof bookIdParamSchema>;
    Body: z.infer<typeof addFavoriteBodySchema>;
  }>,
  reply: FastifyReply,
  bookModel: BookModel,
  favoriteModel: FavoriteModel,
) {
  const params = bookIdParamSchema.parse(request.params);
  const body = addFavoriteBodySchema.parse(request.body);

  // Verify book exists (supports both MongoDB _id and workId)
  const book = await findBookByIdOrWorkId(bookModel, params.id);
  if (!book) {
    return reply.code(404).send({
      error: {
        code: 'NotFound',
        message: 'Book not found',
      },
    });
  }

  // Use the MongoDB _id for bookId in favorites (not the workId)
  const bookId = (book as any)._id;

  // Create favorite
  try {
    const favorite = await favoriteModel.create({
      bookId: bookId,
      workId: book.workId,
      note: body.note,
    });

    const response = transformFavoriteToResponse(favorite);
    return reply.code(201).send(response);
  } catch (error: any) {
    // Handle MongoDB errors
    if (error.code === 11000 || error.codeName === 'DuplicateKey') {
      return reply.code(409).send({
        error: {
          code: 'Conflict',
          message: 'Favorite already exists for this book',
        },
      });
    }
    // Re-throw other errors to be handled by error handler
    throw error;
  }
}

/**
 * Get paginated list of favorites with book summary
 */
export async function getFavorites(
  request: FastifyRequest<{Querystring: z.infer<typeof paginationQuerySchema>}>,
  reply: FastifyReply,
  favoriteModel: FavoriteModel,
) {
  const query = paginationQuerySchema.parse(request.query);
  const page = query.page || 1;
  const limit = query.limit || 10;
  const skip = (page - 1) * limit;

  const collection = favoriteModel.getCollection();

  // Use aggregation pipeline to join with books collection
  // Convert bookId string to ObjectId for lookup
  const pipeline = [
    {
      $addFields: {
        bookIdObjectId: {
          $cond: {
            if: {$eq: [{$type: '$bookId'}, 'string']},
            then: {$toObjectId: '$bookId'},
            else: '$bookId',
          },
        },
      },
    },
    {
      $lookup: {
        from: 'books',
        localField: 'bookIdObjectId',
        foreignField: '_id',
        as: 'book',
      },
    },
    {
      $unwind: {
        path: '$book',
        preserveNullAndEmptyArrays: false, // Only include favorites with valid books
      },
    },
    {
      $project: {
        id: {$toString: '$_id'},
        bookId: {$toString: '$bookIdObjectId'},
        workId: 1,
        note: 1,
        createdAt: 1,
        book: {
          title: 1,
          authors: 1,
          firstPublishYear: 1,
        },
      },
    },
    {
      $skip: skip,
    },
    {
      $limit: limit,
    },
  ];

  const favorites = await collection.aggregate(pipeline).toArray();
  const totalCount = await collection.countDocuments({});

  const hasMore = skip + favorites.length < totalCount;

  return reply.code(200).send({
    items: favorites,
    page,
    limit,
    hasMore,
  });
}
