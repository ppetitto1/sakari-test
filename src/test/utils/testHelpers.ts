import {FastifyInstance} from 'fastify';
import Fastify from 'fastify';
import {Db} from 'mongodb';
import {getTestDb, clearTestDb, closeTestDb} from './testDb.js';
import {registerRoutes} from '../../routes/index.js';
import {errorHandlerPlugin} from '../../plugins/errorHandler.js';
import {securityPlugin} from '../../plugins/security.js';
import {requestLoggingPlugin} from '../../plugins/requestLogging.js';

/**
 * Create a test Fastify instance with all plugins registered
 */
export async function createTestApp(): Promise<{app: FastifyInstance; db: Db}> {
  const app = Fastify({logger: false}); // Disable logger in tests
  const db = await getTestDb();

  // Register plugins
  await app.register(securityPlugin);
  await app.register(requestLoggingPlugin);
  await app.register(errorHandlerPlugin);

  // Register routes
  await registerRoutes(app, db);

  return {app, db};
}

/**
 * Setup test environment (before each test)
 */
export async function setupTest(): Promise<Db> {
  const db = await getTestDb();
  await clearTestDb();
  return db;
}

/**
 * Teardown test environment (after each test)
 */
export async function teardownTest(): Promise<void> {
  await clearTestDb();
}

/**
 * Cleanup all test resources (after all tests)
 */
export async function cleanupTest(): Promise<void> {
  await closeTestDb();
}

/**
 * Helper to wait for async operations
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
