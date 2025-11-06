import {z} from 'zod';

export const bookSchema = z.object({
  _id: z.string().optional(),
  id: z.string().optional(), // Computed from _id for API responses
  workId: z.string().min(1), // Required, unique identifier from OpenLibrary
  title: z.string().min(1),
  authors: z.array(z.string()).min(1), // At least one author required
  firstPublishYear: z.number().int().positive().optional(),
  description: z.string().optional(),
  subjects: z.array(z.string()).optional(),
  createdAt: z.date().optional(),
  updatedAt: z.date().optional(),
});

export type Book = z.infer<typeof bookSchema>;

