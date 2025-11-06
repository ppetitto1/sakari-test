import {FastifyInstance} from 'fastify';
import {bookRoutes} from './books.js';
import {Db} from 'mongodb';
//import {env} from '../config.js';

export async function registerRoutes(fastify: FastifyInstance, db: Db) {
  // Health check
  fastify.get('/', async (request, reply) => {
    return {status: 'ok', message: 'Fastify + MongoDB server is running'};
  });

  // Register book routes
  await bookRoutes(fastify, db);
}
