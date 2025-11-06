import {config} from 'dotenv';
import {z} from 'zod';

// Load .env file
config();

const envSchema = z.object({
  MONGODB_URI: z.string().default(process.env.MONGODB_URI || 'mongodb://localhost:27017'),
  DB_NAME: z.string().default(process.env.DB_NAME || 'testdb'),
  PORT: z.coerce.number().default(3000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  // OpenLibrary API configuration
  OPENLIBRARY_BASE_URL: z
    .string()
    .url()
    .default(process.env.OPENLIBRARY_BASE_URL || 'https://openlibrary.org'),
  // HTTP client configuration
  HTTP_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(process.env.HTTP_TIMEOUT_MS ? Number(process.env.HTTP_TIMEOUT_MS) : 30000),
  HTTP_RETRY_MAX_ATTEMPTS: z.coerce
    .number()
    .int()
    .min(0)
    .max(5)
    .default(process.env.HTTP_RETRY_MAX_ATTEMPTS ? Number(process.env.HTTP_RETRY_MAX_ATTEMPTS) : 1),
  // Rate limiting configuration
  RATE_LIMIT_MAX: z.coerce
    .number()
    .int()
    .positive()
    .default(process.env.RATE_LIMIT_MAX ? Number(process.env.RATE_LIMIT_MAX) : 100),
  RATE_LIMIT_TIME_WINDOW_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(process.env.RATE_LIMIT_TIME_WINDOW_MS ? Number(process.env.RATE_LIMIT_TIME_WINDOW_MS) : 60000),
  // Authentication configuration
  API_KEY: z
    .string()
    .optional()
    .default(process.env.API_KEY || ''),
});

export const env = envSchema.parse(process.env);
