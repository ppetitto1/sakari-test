import {FastifySwaggerOptions} from '@fastify/swagger';

/**
 * Swagger/OpenAPI configuration for the API documentation
 */
export const swaggerConfig = {
  mode: 'dynamic' as const,
  openapi: {
    info: {
      title: 'Sakari Test API',
      description: 'A Fastify + MongoDB API for managing books and favorites with OpenLibrary integration',
      version: '1.0.0',
    },
    servers: [
      {
        url: 'http://localhost:3000',
        description: 'Development server',
      },
    ],
    tags: [
      {name: 'Search', description: 'Search books via OpenLibrary API'},
      {name: 'Works', description: 'Get work details from OpenLibrary API'},
      {name: 'Books', description: 'Manage books in the database'},
      {name: 'Favorites', description: 'Manage favorite books'},
    ],
    components: {
      securitySchemes: {
        apiKey: {
          type: 'apiKey',
          name: 'X-API-Key',
          in: 'header',
          description: 'API Key for authentication (required for write operations)',
        },
      },
    },
  },
} satisfies FastifySwaggerOptions;

/**
 * Swagger UI configuration
 */
export const swaggerUIConfig = {
  routePrefix: '/docs',
  uiConfig: {
    docExpansion: 'list' as const,
    deepLinking: false,
  },
  staticCSP: true,
  transformStaticCSP: (header: string) => header,
  transformSpecification: (swaggerObject: any) => {
    return swaggerObject;
  },
};

