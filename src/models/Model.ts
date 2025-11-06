import {Collection, ObjectId, Document} from 'mongodb';
import {z} from 'zod';

type ZodSchema = z.ZodObject<any>;

export class Model<T extends ZodSchema> {
  private collection: Collection<Document>;
  private schema: T;

  constructor(collection: Collection<Document>, schema: T) {
    this.collection = collection;
    this.schema = schema;
  }

  async create(data: z.input<T>): Promise<z.output<T>> {
    const validated = this.schema.parse({
      ...(data as object),
      createdAt: new Date(),
      updatedAt: new Date(),
    }) as Document;
    const result = await this.collection.insertOne(validated);
    const insertedDoc = await this.collection.findOne({_id: result.insertedId});
    if (!insertedDoc) {
      throw new Error('Failed to retrieve inserted document');
    }
    return this.parseDocument(insertedDoc);
  }

  async findById(id: string): Promise<z.output<T> | null> {
    const doc = await this.collection.findOne({_id: new ObjectId(id)});
    if (!doc) return null;
    return this.parseDocument(doc);
  }

  /**
   * Parse a MongoDB document through the schema, handling date conversions
   */
  public parseDocument(doc: any): z.output<T> {
    // Convert MongoDB document to plain object, handling dates
    const parsed: any = {
      ...doc,
      _id: doc._id.toString(),
    };

    // Ensure date fields are Date objects if they exist and are not already Date objects
    if ('createdAt' in doc && doc.createdAt !== null && doc.createdAt !== undefined) {
      if (!(doc.createdAt instanceof Date)) {
        parsed.createdAt = new Date(doc.createdAt);
      }
    }
    if ('updatedAt' in doc && doc.updatedAt !== null && doc.updatedAt !== undefined) {
      if (!(doc.updatedAt instanceof Date)) {
        parsed.updatedAt = new Date(doc.updatedAt);
      }
    }

    return this.schema.parse(parsed);
  }

  async find(filter: Record<string, any> = {}): Promise<z.output<T>[]> {
    const docs = await this.collection.find(filter).toArray();
    return docs.map((doc) => this.parseDocument(doc));
  }

  /**
   * Find documents with pagination
   * @param filter - MongoDB filter
   * @param page - Page number (1-indexed)
   * @param limit - Number of documents per page
   * @returns Object with items, page, limit, totalCount, and hasMore
   */
  async findPaginated(
    filter: Record<string, any> = {},
    page: number = 1,
    limit: number = 10,
  ): Promise<{
    items: z.output<T>[];
    page: number;
    limit: number;
    totalCount: number;
    hasMore: boolean;
  }> {
    const skip = (page - 1) * limit;
    const [docs, totalCount] = await Promise.all([
      this.collection.find(filter).skip(skip).limit(limit).toArray(),
      this.collection.countDocuments(filter),
    ]);

    const items = docs.map((doc) => this.parseDocument(doc));

    const hasMore = skip + items.length < totalCount;

    return {
      items,
      page,
      limit,
      totalCount,
      hasMore,
    };
  }

  async updateById(id: string, data: Partial<z.input<T>>): Promise<z.output<T> | null> {
    const partialSchema = this.schema.partial();
    const validated = partialSchema.parse({
      ...(data as object),
      updatedAt: new Date(),
    }) as Document;
    const result = await this.collection.findOneAndUpdate({_id: new ObjectId(id)}, {$set: validated}, {returnDocument: 'after'});
    if (!result) return null;
    return this.parseDocument(result);
  }

  async deleteById(id: string): Promise<boolean> {
    const result = await this.collection.deleteOne({_id: new ObjectId(id)});
    return result.deletedCount > 0;
  }

  async delete(filter: Record<string, any>): Promise<boolean> {
    const result = await this.collection.deleteOne(filter);
    return result.deletedCount > 0;
  }

  async deleteMany(filter: Record<string, any> = {}): Promise<number> {
    const result = await this.collection.deleteMany(filter);
    return result.deletedCount;
  }

  // Clear all documents from the collection (useful for testing)
  async clear(): Promise<number> {
    const result = await this.collection.deleteMany({});
    return result.deletedCount;
  }

  // Drop the entire collection (useful for testing)
  async drop(): Promise<boolean> {
    try {
      await this.collection.drop();
      return true;
    } catch (error) {
      // Collection might not exist
      return false;
    }
  }

  /**
   * Get the underlying MongoDB collection (for advanced operations like aggregation)
   */
  getCollection(): Collection<Document> {
    return this.collection;
  }

  /**
   * Run an aggregation pipeline
   */
  async aggregate(pipeline: any[]): Promise<any[]> {
    return this.collection.aggregate(pipeline).toArray();
  }
}
