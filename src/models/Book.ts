import {Db} from 'mongodb';
import {Model} from './Model.js';
import {bookSchema} from '../schemas/book.js';
import {z} from 'zod';

export type BookModel = Model<typeof bookSchema> & {
  upsertByWorkId: (data: z.input<typeof bookSchema>) => Promise<z.output<typeof bookSchema>>;
};

export async function createBookModel(db: Db): Promise<BookModel> {
  const collection = db.collection('books');

  // Create unique index on workId - await to ensure it exists before use
  try {
    await collection.createIndex({workId: 1}, {unique: true});
  } catch (error: any) {
    // Error code 85 = IndexOptionsConflict (index already exists with different options)
    // Error code 86 = IndexKeySpecsConflict (index already exists)
    // We can ignore these, but log other errors
    if (error.code !== 85 && error.code !== 86) {
      console.warn('Failed to create unique index on books.workId:', error.message);
    }
  }

  const model = new Model(collection, bookSchema);

  // Add upsert by workId method
  const upsertByWorkId = async (data: z.input<typeof bookSchema>): Promise<z.output<typeof bookSchema>> => {
    // Parse and validate input, excluding _id and id
    const {_id, id, ...inputData} = data as any;
    const validated = bookSchema.parse({
      ...inputData,
      updatedAt: new Date(),
    });

    // Prepare document for MongoDB (exclude _id and id)
    const {_id: _, id: __, ...dbData} = validated as any;

    try {
      // Use findOneAndUpdate with upsert: true
      const result = await collection.findOneAndUpdate(
        {workId: validated.workId},
        {
          $set: {
            ...dbData,
            updatedAt: new Date(),
          },
          $setOnInsert: {
            createdAt: new Date(),
          },
        },
        {
          upsert: true,
          returnDocument: 'after',
        },
      );

      if (!result) {
        throw new Error('Failed to upsert book');
      }

      // Parse the result directly using the model's parseDocument method
      // The result from findOneAndUpdate contains the full document
      return model.parseDocument(result);
    } catch (error: any) {
      // Handle duplicate key error (shouldn't happen with unique index, but handle gracefully)
      if (error.code === 11000 || error.codeName === 'DuplicateKey') {
        // If duplicate key error, try to fetch existing document
        const existing = await collection.findOne({workId: validated.workId});
        if (existing) {
          // Parse the existing document using the model's parseDocument method
          return model.parseDocument(existing);
        }
      }
      throw error;
    }
  };

  return Object.assign(model, {upsertByWorkId});
}
