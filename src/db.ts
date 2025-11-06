import {MongoClient, Db} from 'mongodb';
import {env} from './config.js';

export class DbWrapper {
  private client: MongoClient | null = null;
  private db: Db | null = null;
  private uri: string;
  private dbName: string;

  constructor(uri?: string, dbName?: string) {
    this.uri = uri || env.MONGODB_URI;
    this.dbName = dbName || env.DB_NAME;
  }

  async connect(): Promise<Db> {
    if (this.db) {
      return this.db;
    }

    this.client = new MongoClient(this.uri);

    try {
      await this.client.connect();
      this.db = this.client.db(this.dbName);
      console.log('Connected to MongoDB');
      return this.db;
    } catch (error) {
      console.error('MongoDB connection error:', error);
      throw error;
    }
  }

  getDb(): Db {
    if (!this.db) {
      throw new Error('Database not connected. Call connect() first.');
    }
    return this.db;
  }

  async close(): Promise<void> {
    if (this.client) {
      await this.client.close();
      this.db = null;
      this.client = null;
      console.log('MongoDB connection closed');
    }
  }
}
