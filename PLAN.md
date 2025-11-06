# OpenLibrary Service Implementation Plan

## Overview

This plan outlines the implementation of an OpenLibrary service integration with local database persistence for books and favorites. The implementation will follow the existing project structure and patterns.

## Project Structure Analysis

- **Framework**: Fastify
- **Database**: MongoDB with Model class wrapper (Zod validation)
- **HTTP Client**: Custom HttpClient class (needs retry enhancement)
- **Logger**: ConsoleLogger (pino-based)
- **Config**: dotenv + Zod validation
- **Existing patterns**: routes/, models/, schemas/, services/, utils/

---

## Phase 1: Configuration & Environment Setup

### 1.1 Update `src/config.ts`

- Add `OPENLIBRARY_BASE_URL` (default: `https://openlibrary.org`)
- Add `HTTP_TIMEOUT_MS` (default: `30000`)
- Add `HTTP_RETRY_MAX_ATTEMPTS` (default: `1`)
- Add `RATE_LIMIT_MAX` (default: `100`)
- Add `RATE_LIMIT_TIME_WINDOW_MS` (default: `60000`)

### 1.2 Create `.env.example`

- Document all environment variables
- Include MongoDB URI, OpenLibrary settings, HTTP timeouts, rate limits

---

## Phase 2: Enhance HttpClient for Retry Logic

### 2.1 Update `src/utils/HttpClient.ts`

- Enhance `executeWithRetry()` method to:
  - Check for 5xx status codes
  - Implement retry logic (max 1 retry as specified)
  - Add exponential backoff (simple delay between retries)
  - Respect `retryAttempts` from options/request
  - Log retry attempts

### 2.2 Error Handling

- Ensure HttpClient throws errors with status codes accessible
- Preserve error context for upstream handling

---

## Phase 3: Error Response Standardization

### 3.1 Create `src/utils/errorHandler.ts`

- Create standardized error response format:
  ```typescript
  {
    error: {
      code: string,  // e.g., "EXTERNAL_API_ERROR", "NOT_FOUND", "VALIDATION_ERROR"
      message: string
    }
  }
  ```
- Map HTTP status codes to error codes
- Create helper functions:
  - `createErrorResponse(code: string, message: string)`
  - `handleHttpError(error: Error, logger: Logger)`
  - `handleValidationError(error: ZodError, logger: Logger)`

### 3.2 Create Fastify Error Handler Plugin

- Create `src/plugins/errorHandler.ts`
- Register global error handler in `server.ts`
- Standardize all error responses across routes

---

## Phase 4: Database Schemas & Models

### 4.1 Create `src/schemas/book.ts`

- Zod schema for Book:
  ```typescript
  {
    _id: string (optional, MongoDB ObjectId),
    id: string (optional, computed from _id for API responses),
    workId: string (required, unique),
    title: string (required),
    authors: string[] (required),
    firstPublishYear: number (optional),
    description: string (optional),
    subjects: string[] (optional),
    createdAt: Date (optional),
    updatedAt: Date (optional)
  }
  ```
- **Note**: API responses should use `id` (string representation of `_id`) instead of `_id` for consistency with API examples

### 4.2 Create `src/schemas/favorite.ts`

- Zod schema for Favorite:
  ```typescript
  {
    _id: string (optional, MongoDB ObjectId),
    id: string (optional, computed from _id for API responses),
    bookId: string (required, references Book._id),
    workId: string (required, for quick lookup),
    note: string (optional),
    createdAt: Date (optional),
    updatedAt: Date (optional)
  }
  ```
- **Note**: API responses should use `id` and `bookId` (string representations) for consistency

### 4.3 Create `src/models/Book.ts`

- Similar to `User.ts` pattern
- Export `createBookModel(db: Db)` function
- Returns `Model<typeof bookSchema>`

### 4.4 Create `src/models/Favorite.ts`

- Similar to `User.ts` pattern
- Export `createFavoriteModel(db: Db)` function
- Returns `Model<typeof favoriteSchema>`

### 4.5 Database Indexes

- Add unique index on `books.workId`
- Add index on `favorites.bookId`
- Add index on `favorites.workId`

---

## Phase 5: OpenLibrary Service Class

### 5.1 Create `src/services/OpenLibrary.ts`

- **Class**: `OpenLibraryService`
- **Constructor**: Takes `HttpClient` instance and `Logger` instance
- **Properties**:
  - `private httpClient: HttpClient`
  - `private logger: Logger`
  - `private baseUrl: string` (from config)

### 5.2 Methods:

#### `searchBooks(query: string, page: number = 1, limit: number = 10)`

- **Purpose**: Search OpenLibrary API
- **Endpoint**: `GET https://openlibrary.org/search.json?q={query}&page={page}&limit={limit}`
- **Error Handling**:
  - Try-catch around HttpClient call
  - Handle timeout errors
  - Handle 5xx errors (with retry via HttpClient)
  - Handle 4xx errors (no retry)
  - Log errors appropriately
- **Response Normalization**:
  - Extract `docs` array from OpenLibrary response
  - Transform to normalized format:
    ```typescript
    {
      items: [{
        workId: string,  // from docs[].key (e.g., "/works/OL82563W" -> "OL82563W")
        title: string,   // from docs[].title
        authors: string[], // from docs[].author_name (array)
        firstPublishYear: number // from docs[].first_publish_year
      }],
      page: number,
      limit: number,
      hasMore: boolean  // calculated from numFound vs returned items
    }
    ```
- **Return Type**: Promise of normalized response

#### `getWorkDetails(workId: string)`

- **Purpose**: Get detailed work information
- **Endpoint**: `GET https://openlibrary.org/works/{workId}.json`
- **Error Handling**: Same as searchBooks
- **Response Normalization**:
  - Transform OpenLibrary response to:
    ```typescript
    {
      workId: string,
      title: string,
      description: string,  // from description.value or description
      subjects: string[],   // from subjects array
      authors: string[]     // from authors array (extract author names)
    }
    ```
- **Return Type**: Promise of normalized response

### 5.3 Helper Methods:

- `normalizeSearchResults(openLibraryResponse: any, page: number, limit: number)`
- `normalizeWorkDetails(openLibraryResponse: any, workId: string)`
- `extractWorkIdFromKey(key: string): string` // "/works/OL82563W" -> "OL82563W"
- `extractAuthors(authors: any[]): string[]` // Handle various author formats

---

## Phase 6: Controllers/Route Handlers

### 6.1 Create `src/controllers/bookController.ts`

- **Functions**:
  - `searchBooks(request, reply)` - calls OpenLibraryService.searchBooks()
    - Returns 200 OK with normalized search results
  - `getWorkDetails(request, reply)` - calls OpenLibraryService.getWorkDetails()
    - Returns 200 OK with normalized work details
  - `createBook(request, reply)` - upserts book in DB
    - Returns 201 Created with full book object (including `id` field)
    - Transform `_id` to `id` in response
  - `getBooks(request, reply)` - paginated list from DB
    - Returns 200 OK with paginated results
    - Transform `_id` to `id` in each item
  - `getBookById(request, reply)` - get single book from DB
    - Returns 200 OK with book object
    - Returns 404 if not found
    - Transform `_id` to `id` in response
  - `addFavorite(request, reply)` - create favorite for book
    - Returns 201 Created with favorite object (including `id` and `bookId` fields)
    - Validate bookId exists before creating
    - Transform `_id` to `id` and `bookId` in response
  - `getFavorites(request, reply)` - paginated list with book summary join
    - Returns 200 OK with paginated favorites
    - Include book summary (title, authors, firstPublishYear) in each favorite
    - Transform all `_id` fields to `id` in response

### 6.2 Input Validation

- Use Zod schemas for request validation
- Create `src/schemas/requests.ts`:
  - `searchBooksQuerySchema` - validates query, page, limit
  - `createBookBodySchema` - validates POST /api/books body
  - `addFavoriteBodySchema` - validates POST /api/books/:id/favorites body
  - `paginationQuerySchema` - validates page, limit for list endpoints

### 6.3 Error Handling in Controllers

- Wrap all async operations in try-catch
- Use standardized error response format
- Log errors with context
- Return appropriate HTTP status codes

---

## Phase 7: Routes

### 7.1 Create `src/routes/books.ts`

- **Routes**:
  - `GET /api/search` - Search books (query params: query, page, limit)
  - `GET /api/works/:workId` - Get work details
  - `POST /api/books` - Create/upsert book
  - `GET /api/books` - List books (query params: page, limit)
  - `GET /api/books/:id` - Get book by ID
  - `POST /api/books/:id/favorites` - Add favorite
  - `GET /api/favorites` - List favorites with book summary (query params: page, limit)

### 7.2 Route Registration

- Update `src/routes/index.ts` to register book routes
- Pass required dependencies (models, service, logger)

### 7.3 Route Validation

- Use Fastify's schema validation
- Define schemas for each route (query, params, body)
- Return validation errors in standardized format

---

## Phase 8: Database Operations

### 8.1 Book Operations

- **Upsert by workId**: Use MongoDB `findOneAndUpdate` with `upsert: true`
  - Match on `workId` field
  - Return updated/created document
  - Transform `_id` to `id` in response
- **Pagination**: Use MongoDB `skip()` and `limit()`
  - Calculate `hasMore`: `(page * limit) < totalCount`
  - Transform all `_id` fields to `id` in response
- **Get by ID**: Use existing Model.findById()
  - Transform `_id` to `id` in response

### 8.2 Favorite Operations

- **Create**: Validate bookId exists before creating favorite
  - Convert string `bookId` to ObjectId for lookup
  - Return 404 if book not found
  - Transform `_id` to `id` and `bookId` to string in response
- **List with Join**: Use MongoDB aggregation pipeline:

  ```javascript
  [
    { $lookup: { from: "books", localField: "bookId", foreignField: "_id", as: "book" } },
    { $unwind: "$book" },
    { $project: {
        id: { $toString: "$_id" },
        bookId: { $toString: "$bookId" },
        workId: 1,
        note: 1,
        createdAt: 1,
        book: {
          title: 1,
          authors: 1,
          firstPublishYear: 1
        }
      }
    },
    { $skip: ... },
    { $limit: ... }
  ]
  ```

  - Transform all ObjectIds to strings in response

### 8.3 Error Handling

- Handle duplicate key errors (workId uniqueness)
- Handle not found errors (bookId references)
- Return appropriate error codes

---

## Phase 9: Security & Middleware

### 9.1 Rate Limiting

- Install `@fastify/rate-limit`
- Configure rate limiting:
  - Public routes (search, works): Configurable limit
  - Other routes: Standard limit
- Return standardized error on rate limit exceeded

### 9.2 Security Headers

- Install `@fastify/helmet`
- Configure sensible defaults
- Register in `server.ts`

### 9.3 CORS (if needed)

- Configure CORS if frontend will be separate
- Use `@fastify/cors`

---

## Phase 10: Logging Integration

### 10.1 Request Logging

- Log all API requests (method, path, query params)
- Use existing Logger instance
- Log at INFO level

### 10.2 Error Logging

- Log errors with full context:
  - Error message
  - Stack trace
  - Request details (method, path, params, body)
  - External API errors (status, response body)
- Use Logger.error() method

### 10.3 Performance Logging

- Log external API call durations
- Log database query durations (optional)
- Use Logger.debug() for detailed logs

---

## Phase 11: Testing

### 11.1 Setup Testing Infrastructure

- Install `jest` and `@types/jest`
- Install `supertest` and `@types/supertest`
- Configure Jest for TypeScript (update `jest.config.js` or create)
- Setup test database configuration
- Create test utilities:
  - `src/test/utils/testDb.ts` - Test database setup/teardown
  - `src/test/utils/testHelpers.ts` - Common test helpers
  - `src/test/utils/mocks.ts` - Mock factories

### 11.2 Unit Tests

- **OpenLibraryService Tests** (`src/services/__tests__/OpenLibrary.test.ts`):
  - Test `searchBooks()` with mocked HttpClient
  - Test `getWorkDetails()` with mocked HttpClient
  - Test normalization helpers
  - Test error handling (timeouts, 5xx, 4xx)
  - Test retry logic
- **Validation Tests** (`src/schemas/__tests__/requests.test.ts`):
  - Test all Zod schemas
  - Test edge cases (empty strings, invalid types, etc.)
- **Error Handler Tests** (`src/utils/__tests__/errorHandler.test.ts`):
  - Test error response formatting
  - Test error code mapping

### 11.3 Integration Tests

- **Route Tests** (`src/routes/__tests__/books.test.ts`):
  - Test all endpoints with supertest
  - Test happy paths
  - Test error scenarios (404, 400, 500)
  - Test pagination
  - Test validation errors
- **Database Integration Tests** (`src/models/__tests__/Book.test.ts`, `src/models/__tests__/Favorite.test.ts`):
  - Test CRUD operations
  - Test upsert behavior
  - Test aggregation pipeline for favorites
  - Test indexes and constraints

### 11.4 Test Structure

```
src/
  test/
    utils/
      testDb.ts
      testHelpers.ts
      mocks.ts
    fixtures/
      books.json
      openLibraryResponses.json
  services/
    __tests__/
      OpenLibrary.test.ts
  routes/
    __tests__/
      books.test.ts
  models/
    __tests__/
      Book.test.ts
      Favorite.test.ts
```

### 11.5 Test Scripts

- Add to `package.json`:
  - `"test": "jest"`
  - `"test:watch": "jest --watch"`
  - `"test:coverage": "jest --coverage"`

---

## Phase 12: Linting & Formatting

### 12.1 ESLint Configuration

- Ensure ESLint is properly configured (check existing setup)
- Add rules for:
  - TypeScript best practices
  - Async/await error handling
  - No console.log (use logger)
  - Consistent code style

### 12.2 Prettier/Biome Configuration

- Configure Prettier or Biome for code formatting
- Add format script to `package.json`: `"format": "prettier --write \"src/**/*.ts\""`
- Add format check script: `"format:check": "prettier --check \"src/**/*.ts\""`
- Consider pre-commit hooks (optional)

### 12.3 Code Quality Checks

- Ensure all code follows project patterns
- Small, focused functions
- Clear naming conventions
- Thoughtful comments where needed
- No secrets in code

---

## Phase 13: Stretch Goals

### 13.1 Authentication (Stretch)

#### Option A: Static API Key

- **Implementation**:
  - Add `API_KEY` to config (from env)
  - Create `src/middleware/auth.ts`:
    - Check `X-API-Key` header
    - Validate against configured API key
    - Return 401 if invalid/missing
  - Protect write endpoints:
    - `POST /api/books`
    - `POST /api/books/:id/favorites`
  - Keep read endpoints public:
    - `GET /api/search`
    - `GET /api/works/:workId`
    - `GET /api/books`
    - `GET /api/books/:id`
    - `GET /api/favorites`

#### Option B: JWT with Seeded User

- **Implementation**:
  - Install `@fastify/jwt`
  - Create `src/models/User.ts` (if not exists) or use existing
  - Create seed script: `src/scripts/seedUser.ts`
  - Create auth routes:
    - `POST /api/auth/login` - Returns JWT token
    - `POST /api/auth/register` - Create user (optional, or seed only)
  - Create JWT middleware:
    - Verify JWT token from `Authorization: Bearer <token>` header
    - Attach user to request
  - Protect write endpoints with JWT middleware

### 13.2 Caching Layer (Stretch)

#### Option A: In-Process Cache

- **Implementation**:
  - Create `src/utils/cache.ts`:
    - Use Map or LRU cache (install `lru-cache`)
    - TTL-based expiration (e.g., 1 hour for work details)
    - Key format: `work:${workId}`
  - Update `OpenLibraryService.getWorkDetails()`:
    - Check cache first
    - If cache hit, return cached data
    - If cache miss, call API and store result
  - Add cache headers to responses:
    - `Cache-Control: public, max-age=3600`
    - `ETag` header (optional)

#### Option B: Redis Cache

- **Implementation**:
  - Install `ioredis` or `redis`
  - Add `REDIS_URL` to config
  - Create `src/utils/redisCache.ts`:
    - Redis client wrapper
    - Get/Set with TTL
    - Error handling (graceful degradation)
  - Update `OpenLibraryService.getWorkDetails()`:
    - Check Redis first
    - Fallback to API if cache miss
    - Store in Redis with TTL
  - Add cache headers to responses

### 13.3 OpenAPI/Swagger Documentation (Stretch)

- **Implementation**:
  - Install `@fastify/swagger` and `@fastify/swagger-ui`
  - Create `src/config/swagger.ts`:
    - Define OpenAPI 3.0 schema
    - Document all endpoints
    - Include request/response schemas
    - Include error responses
  - Register Swagger plugin in `server.ts`
  - Access docs at `/docs`
  - Include:
    - All route descriptions
    - Query parameters
    - Request bodies
    - Response examples
    - Error codes

---

## Implementation Order

### Core Implementation (Required)

1. **Phase 1**: Configuration & Environment Setup
2. **Phase 2**: Enhance HttpClient for Retry Logic
3. **Phase 3**: Error Response Standardization
4. **Phase 4**: Database Schemas & Models
5. **Phase 5**: OpenLibrary Service Class
6. **Phase 6**: Controllers/Route Handlers
7. **Phase 7**: Routes
8. **Phase 8**: Database Operations (integrated with routes)
9. **Phase 9**: Security & Middleware
10. **Phase 10**: Logging Integration (throughout implementation)
11. **Phase 11**: Testing (Jest + supertest)
12. **Phase 12**: Linting & Formatting

### Stretch Goals (Optional)

13. **Phase 13.1**: Authentication (API Key or JWT)
14. **Phase 13.2**: Caching Layer (In-process or Redis)
15. **Phase 13.3**: OpenAPI/Swagger Documentation

---

## Key Design Decisions

1. **Service Layer**: Separate OpenLibraryService from route handlers for testability and reusability
2. **Normalization**: Transform OpenLibrary responses to consistent internal format
3. **Upsert Pattern**: Use workId as unique identifier for books (natural key)
4. **Error Format**: Standardized `{error: {code, message}}` format across all endpoints
5. **Pagination**: Consistent pagination pattern (page, limit, hasMore)
6. **Retry Logic**: Simple retry (max 1) for 5xx errors only, handled at HttpClient level
7. **Validation**: Zod schemas for all inputs (query params, body, path params)
8. **Database**: MongoDB with Model wrapper for consistency with existing code

---

## Dependencies to Add

### Required Dependencies

```json
{
  "@fastify/helmet": "^11.x",
  "@fastify/rate-limit": "^9.x",
  "@fastify/cors": "^8.x",
  "jest": "^29.x",
  "@types/jest": "^29.x",
  "supertest": "^6.x",
  "@types/supertest": "^6.x",
  "ts-jest": "^29.x"
}
```

### Optional Dependencies (for Stretch Goals)

```json
{
  "@fastify/jwt": "^7.x", // For JWT auth
  "ioredis": "^5.x", // For Redis caching
  "lru-cache": "^10.x", // For in-process caching
  "@fastify/swagger": "^8.x",
  "@fastify/swagger-ui": "^2.x"
}
```

---

## API Response Format Notes

### Response Field Naming

- **Database**: Uses `_id` (MongoDB ObjectId)
- **API Responses**: Use `id` (string representation of `_id`)
- Transform `_id` → `id` in all controller responses
- Transform `bookId` ObjectId → string in favorite responses

### Example Response Formats

**Search Response**:

```json
{
  "items": [{"workId": "OL263319W", "title": "The Hobbit", "authors": ["J. R. R. Tolkien"], "firstPublishYear": 1937}],
  "page": 1,
  "limit": 5,
  "hasMore": true
}
```

**Create Book Response (201 Created)**:

```json
{
  "id": "507f1f77bcf86cd799439011",
  "workId": "OL263319W",
  "title": "The Hobbit",
  "firstPublishYear": 1937,
  "authors": ["J. R. R. Tolkien"],
  "createdAt": "2024-01-01T00:00:00.000Z"
}
```

**Add Favorite Response (201 Created)**:

```json
{
  "id": "507f1f77bcf86cd799439012",
  "bookId": "507f1f77bcf86cd799439011",
  "note": "Childhood favorite",
  "createdAt": "2024-01-01T00:00:00.000Z"
}
```

## Notes

- All external API calls should have timeout configured
- All database operations should handle connection errors
- Consider adding request ID tracking for better debugging
- All string fields should be trimmed and validated
- WorkId extraction should handle various formats from OpenLibrary
- Always transform MongoDB `_id` to `id` string in API responses
- Use consistent date formatting (ISO 8601)

---

## Evaluation Rubric Considerations

### Clean API Design

- ✅ Clear routes with consistent naming (`/api/search`, `/api/books`, `/api/favorites`)
- ✅ Consistent pagination pattern (`page`, `limit`, `hasMore`)
- ✅ Input validation using Zod schemas
- ✅ Consistent error format: `{error: {code, message}}`
- ✅ Proper HTTP status codes (200, 201, 400, 404, 500)

### External API Integration

- ✅ Timeouts configured (via HttpClient options)
- ✅ Retry logic for 5xx errors (max 1 retry)
- ✅ Response normalization (transform OpenLibrary format to internal format)
- ✅ Resilience: graceful error handling, no crashes on API failures
- ✅ Defensive programming: handle missing/null fields from OpenLibrary

### DB Modeling & Access

- ✅ Sound schema design (Zod validation, proper types)
- ✅ Safe queries (parameterized, no injection risks)
- ✅ Proper indexes (workId unique, bookId indexed)
- ✅ Upsert pattern for books (by workId)
- ✅ Aggregation pipeline for favorites join

### Testing

- ✅ Unit tests for services (OpenLibraryService with mocked HttpClient)
- ✅ Unit tests for validators (Zod schemas)
- ✅ Integration tests for routes (supertest)
- ✅ Test error scenarios
- ✅ Test database operations

### Code Quality

- ✅ Clear project structure (routes/, models/, schemas/, services/, controllers/)
- ✅ Small, focused functions
- ✅ Clear naming conventions
- ✅ Thoughtful comments where needed
- ✅ Separation of concerns (service layer, controllers, routes)

### Ops Basics

- ✅ Environment configuration (.env with validation)
- ✅ Scripts in package.json (build, start, dev, test, format)
- ✅ Linting (ESLint)
- ✅ Formatting (Prettier/Biome)
- ✅ Security headers (Helmet)
- ✅ Rate limiting

## Open Questions / Clarifications Needed

1. Should favorites be unique per book (one favorite per book)? **→ Assume multiple favorites per book allowed**
2. Should we support updating/deleting favorites? **→ Not in initial scope, stretch goal**
3. Should we support updating/deleting books? **→ Not in initial scope, stretch goal**
4. What should happen if OpenLibrary returns partial data (missing fields)? **→ Use defaults (empty array, null, etc.)**
5. What is the expected behavior if OpenLibrary API is completely down? **→ Return 503 with EXTERNAL_API_ERROR code**
