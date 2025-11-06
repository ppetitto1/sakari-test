import {Db} from 'mongodb';
import {Model} from './Model.js';
import {favoriteSchema} from '../schemas/favorite.js';

export async function createFavoriteModel(db: Db): Promise<Model<typeof favoriteSchema>> {
  const collection = db.collection('favorites');

  // Create indexes - await to ensure they exist before use
  try {
    await collection.createIndex({bookId: 1});
  } catch (error: any) {
    // Error code 85 = IndexOptionsConflict, 86 = IndexKeySpecsConflict
    if (error.code !== 85 && error.code !== 86) {
      console.warn('Failed to create index on favorites.bookId:', error.message);
    }
  }

  try {
    await collection.createIndex({workId: 1});
  } catch (error: any) {
    if (error.code !== 85 && error.code !== 86) {
      console.warn('Failed to create index on favorites.workId:', error.message);
    }
  }

  return new Model(collection, favoriteSchema);
}
