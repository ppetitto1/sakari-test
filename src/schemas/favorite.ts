import {z} from 'zod';

export const favoriteSchema = z.object({
  _id: z.string().optional(),
  id: z.string().optional(), // Computed from _id for API responses
  bookId: z.string().min(1), // Required, references Book._id (MongoDB ObjectId as string)
  workId: z.string().min(1), // Required, for quick lookup without join
  note: z.string().optional(),
  createdAt: z.date().optional(),
  updatedAt: z.date().optional(),
});

export type Favorite = z.infer<typeof favoriteSchema>;

