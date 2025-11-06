import Fastify from 'fastify';
import {DbWrapper} from './db.js';
import {env} from './config.js';
import {registerRoutes} from './routes/index.js';
import {errorHandlerPlugin} from './plugins/errorHandler.js';
import {securityPlugin} from './plugins/security.js';
import {requestLoggingPlugin} from './plugins/requestLogging.js';
import swagger from '@fastify/swagger';
import swaggerUI from '@fastify/swagger-ui';
import {swaggerConfig, swaggerUIConfig} from './config/swagger.js';

const fastify = Fastify({logger: true});
const db = new DbWrapper(env.MONGODB_URI, env.DB_NAME);

// Start server
const start = async () => {
  // Register security plugin (helmet, rate limiting, CORS)
  await fastify.register(securityPlugin);

  // Register request logging plugin (must be before error handler)
  await fastify.register(requestLoggingPlugin);

  // Register error handler plugin
  await fastify.register(errorHandlerPlugin);

  // Register Swagger/OpenAPI documentation (only in development)
  if (env.NODE_ENV !== 'production') {
    await fastify.register(swagger, swaggerConfig as any);
    await fastify.register(swaggerUI, swaggerUIConfig);
  }

  // Connect to MongoDB
  try {
    console.log('Connecting to MongoDB');
    console.log(env.MONGODB_URI);
    console.log(env.DB_NAME);
    await db.connect();
    console.log('Connected to MongoDB');

    // Register routes
    await registerRoutes(fastify, db.getDb());
  } catch (error) {
    fastify.log.error({err: error}, 'Failed to start server');
    process.exit(1);
  }

  try {
    await fastify.listen({port: env.PORT, host: '0.0.0.0'});
    fastify.log.info(`Server listening on http://localhost:${env.PORT}`);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

// Graceful shutdown
process.on('SIGINT', async () => {
  await fastify.close();
  await db.close();
  process.exit(0);
});

start();
