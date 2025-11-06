import {z} from 'zod';

/**
 * Query parameters for search endpoint
 */
export const searchBooksQuerySchema = z.object({
  query: z.string().min(1, 'Query parameter is required'),
  page: z.coerce.number().int().positive().default(1).optional(),
  limit: z.coerce.number().int().positive().max(100).default(10).optional(),
});

/**
 * Query parameters for pagination
 */
export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1).optional(),
  limit: z.coerce.number().int().positive().max(100).default(10).optional(),
});

/**
 * Request body for creating/upserting a book
 */
export const createBookBodySchema = z.object({
  workId: z.string().min(1, 'workId is required'),
  title: z.string().min(1, 'title is required'),
  authors: z.array(z.string()).min(1, 'At least one author is required'),
  firstPublishYear: z.number().int().positive().optional(),
  description: z.string().optional(),
  subjects: z.array(z.string()).optional(),
});

/**
 * Request body for adding a favorite
 */
export const addFavoriteBodySchema = z.object({
  note: z.string().optional(),
});

/**
 * Path parameter for book ID
 */
export const bookIdParamSchema = z.object({
  id: z.string().min(1, 'Book ID is required'),
});

/**
 * Path parameter for work ID
 */
export const workIdParamSchema = z.object({
  workId: z.string().min(1, 'Work ID is required'),
});
