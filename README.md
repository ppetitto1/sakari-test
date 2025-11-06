# Sakari Test API

A Fastify + MongoDB API for managing books and favorites with OpenLibrary integration. Built with TypeScript, featuring authentication, caching, and comprehensive API documentation.

## Features

- 🔍 **Book Search** - Search books via OpenLibrary API
- 📚 **Book Management** - Create and manage books in MongoDB
- ⭐ **Favorites** - Save favorite books with notes
- 🔐 **Authentication** - API key authentication for write operations
- 💾 **Caching** - In-process LRU cache for OpenLibrary work details
- 📖 **API Documentation** - Interactive Swagger/OpenAPI documentation
- 🛡️ **Security** - Rate limiting, security headers, and CORS protection

## Setup

1. Install dependencies:

```bash
yarn install
# or
npm install
```

2. Create a `.env` file (optional, defaults are provided):

```bash
# Database
MONGODB_URI=mongodb://localhost:27017
DB_NAME=testdb

# Server
PORT=3000
NODE_ENV=development

# OpenLibrary API
OPENLIBRARY_BASE_URL=https://openlibrary.org

# HTTP Client
HTTP_TIMEOUT_MS=30000
HTTP_RETRY_MAX_ATTEMPTS=1

# Rate Limiting
RATE_LIMIT_MAX=100
RATE_LIMIT_TIME_WINDOW_MS=60000

# Authentication (optional - if not set, write endpoints are public)
API_KEY=your-secret-api-key-here
```

3. Build TypeScript:

```bash
yarn build
# or
npm run build
```

4. Start the server:

```bash
yarn start
# or
npm start
```

For development with auto-reload:

```bash
yarn dev
# or
npm run dev
```

## API Endpoints

### Public Endpoints (No Authentication Required)

#### Search Books

- `GET /api/search?query={query}&page={page}&limit={limit}` - Search books via OpenLibrary API
  - Query parameters:
    - `query` (required): Search query string
    - `page` (optional, default: 1): Page number (1-indexed)
    - `limit` (optional, default: 10, max: 100): Results per page

#### Get Work Details

- `GET /api/works/:workId` - Get detailed work information from OpenLibrary API
  - Path parameters:
    - `workId`: OpenLibrary work ID (e.g., "OL82563W")

#### List Books

- `GET /api/books?page={page}&limit={limit}` - Get paginated list of books from database
  - Query parameters:
    - `page` (optional, default: 1): Page number
    - `limit` (optional, default: 10, max: 100): Results per page

#### Get Book by ID

- `GET /api/books/:id` - Get a book by ID (supports both MongoDB `_id` and `workId`)
  - Path parameters:
    - `id`: Book ID (MongoDB ObjectId or workId)

#### List Favorites

- `GET /api/favorites?page={page}&limit={limit}` - Get paginated list of favorites with book summary
  - Query parameters:
    - `page` (optional, default: 1): Page number
    - `limit` (optional, default: 10, max: 100): Results per page

### Protected Endpoints (Require API Key)

These endpoints require the `X-API-Key` header to be set (if `API_KEY` is configured in environment variables).

#### Create/Update Book

- `POST /api/books` - Create or update a book (upsert by workId)
  - Headers: `X-API-Key: {your-api-key}`
  - Body:
    ```json
    {
      "workId": "OL82563W",
      "title": "The Hobbit",
      "authors": ["J. R. R. Tolkien"],
      "firstPublishYear": 1937,
      "description": "Optional description",
      "subjects": ["Fantasy", "Fiction"]
    }
    ```

#### Add Favorite

- `POST /api/books/:id/favorites` - Add a favorite for a book
  - Headers: `X-API-Key: {your-api-key}`
  - Path parameters:
    - `id`: Book ID (MongoDB ObjectId or workId)
  - Body:
    ```json
    {
      "note": "Optional note about the favorite"
    }
    ```

### Health Check

- `GET /` - Health check endpoint

### API Documentation

- `GET /docs` - Interactive Swagger/OpenAPI documentation (development only)

## Authentication

The API supports optional API key authentication for write operations:

1. Set `API_KEY` in your `.env` file
2. Include the API key in the `X-API-Key` header for protected endpoints:
   ```bash
   curl -X POST http://localhost:3000/api/books \
     -H "X-API-Key: your-secret-api-key-here" \
     -H "Content-Type: application/json" \
     -d '{"workId": "OL82563W", "title": "The Hobbit", "authors": ["J. R. R. Tolkien"]}'
   ```

If `API_KEY` is not configured, write endpoints are publicly accessible.

## Caching

The API implements an in-process LRU cache for OpenLibrary work details:

- **TTL**: 1 hour
- **Max Size**: 1000 entries
- **Cache Headers**: Responses include `Cache-Control: public, max-age=3600`

Work details are cached automatically to reduce external API calls and improve response times.

## Rate Limiting

The API implements rate limiting to protect against abuse:

- **Default Limit**: 100 requests per 60 seconds per IP
- **Public Routes**: Higher limits for search and work detail endpoints
- **Configuration**: Adjustable via `RATE_LIMIT_MAX` and `RATE_LIMIT_TIME_WINDOW_MS` environment variables

## Error Responses

All errors follow a standardized format:

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable error message"
  }
}
```

Common error codes:

- `UNAUTHORIZED` - Missing or invalid API key
- `NOT_FOUND` - Resource not found
- `VALIDATION_ERROR` - Request validation failed
- `EXTERNAL_API_ERROR` - Error from OpenLibrary API
- `INTERNAL_SERVER_ERROR` - Server error

## Testing

Run tests:

```bash
yarn test
# or
npm test
```

Run tests in watch mode:

```bash
yarn test:watch
# or
npm run test:watch
```

Run tests with coverage:

```bash
yarn test:coverage
# or
npm run test:coverage
```

### Test Database

To test without affecting your main database:

1. **Use a separate test database** - Set `DB_NAME=testdb` in your `.env` file
2. **Integration tests** - Use the test database configuration in test files

## Development

### Project Structure

```
src/
├── config/          # Configuration files (Swagger, etc.)
├── controllers/     # Route handlers
├── middleware/      # Middleware (authentication, etc.)
├── models/          # Database models
├── plugins/         # Fastify plugins (error handling, security, etc.)
├── routes/          # Route definitions
├── schemas/         # Zod validation schemas
├── services/        # Business logic (OpenLibrary service)
├── test/            # Test files
└── utils/           # Utility functions (cache, HTTP client, logger, etc.)
```

### Code Quality

Format code:

```bash
yarn format
# or
npm run format
```

Check formatting:

```bash
yarn format:check
# or
npm run format:check
```

## Environment Variables

| Variable                    | Description                               | Default                     |
| --------------------------- | ----------------------------------------- | --------------------------- |
| `MONGODB_URI`               | MongoDB connection string                 | `mongodb://localhost:27017` |
| `DB_NAME`                   | Database name                             | `testdb`                    |
| `PORT`                      | Server port                               | `3000`                      |
| `NODE_ENV`                  | Environment (development/production/test) | `development`               |
| `OPENLIBRARY_BASE_URL`      | OpenLibrary API base URL                  | `https://openlibrary.org`   |
| `HTTP_TIMEOUT_MS`           | HTTP request timeout                      | `30000`                     |
| `HTTP_RETRY_MAX_ATTEMPTS`   | Max retry attempts for failed requests    | `1`                         |
| `RATE_LIMIT_MAX`            | Max requests per time window              | `100`                       |
| `RATE_LIMIT_TIME_WINDOW_MS` | Rate limit time window                    | `60000`                     |
| `API_KEY`                   | API key for authentication (optional)     | (empty)                     |

## License

MIT
