import {MongoClient, Db} from 'mongodb';
import {env} from '../../config.js';

let testDb: Db | null = null;
let testClient: MongoClient | null = null;

/**
 * Get or create test database connection
 */
export async function getTestDb(): Promise<Db> {
  if (testDb) {
    return testDb;
  }

  const testDbName = `${env.DB_NAME}_test`;
  const client = new MongoClient(env.MONGODB_URI);
  await client.connect();
  testClient = client;
  testDb = client.db(testDbName);

  return testDb;
}

/**
 * Close test database connection
 */
export async function closeTestDb(): Promise<void> {
  if (testClient) {
    await testClient.close();
    testClient = null;
    testDb = null;
  }
}

/**
 * Clear all collections in test database
 * Note: This may fail silently if the test user doesn't have delete permissions.
 * Tests can still run, but data won't be cleaned up between test runs.
 */
export async function clearTestDb(): Promise<void> {
  if (!testDb) {
    return;
  }

  // Delete from known collections instead of listing all collections
  // (listCollections requires special permissions that test users may not have)
  const knownCollections = ['books', 'favorites'];
  for (const collectionName of knownCollections) {
    try {
      await testDb.collection(collectionName).deleteMany({});
    } catch (error: any) {
      // Ignore permission errors and namespace not found errors
      // Test users may not have delete permissions, but tests can still run
      if (error.codeName === 'NamespaceNotFound' || error.code === 13 || error.message?.includes('not allowed')) {
        // Silently continue - tests can still run without cleanup
        continue;
      }
      // Re-throw other errors
      throw error;
    }
  }
}

/**
 * Drop test database (cleanup)
 */
export async function dropTestDb(): Promise<void> {
  if (!testDb) {
    return;
  }

  await testDb.dropDatabase();
  await closeTestDb();
}
