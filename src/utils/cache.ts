import {LRUCache} from 'lru-cache';
import {WorkDetailsResponse} from '../services/olModels.js';

/**
 * Cache configuration
 */
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
const CACHE_MAX_SIZE = 1000; // Maximum number of entries

/**
 * In-process LRU cache for OpenLibrary work details
 * Key format: `work:${workId}`
 */
const workDetailsCache = new LRUCache<string, WorkDetailsResponse>({
  max: CACHE_MAX_SIZE,
  ttl: CACHE_TTL_MS,
  updateAgeOnGet: false,
  updateAgeOnHas: false,
});

/**
 * Get work details from cache
 */
export function getCachedWorkDetails(workId: string): WorkDetailsResponse | undefined {
  const key = `work:${workId}`;
  return workDetailsCache.get(key);
}

/**
 * Store work details in cache
 */
export function setCachedWorkDetails(workId: string, details: WorkDetailsResponse): void {
  const key = `work:${workId}`;
  workDetailsCache.set(key, details);
}

/**
 * Clear all cached work details
 */
export function clearWorkDetailsCache(): void {
  workDetailsCache.clear();
}

/**
 * Get cache statistics
 */
export function getCacheStats(): {size: number; maxSize: number; ttl: number} {
  return {
    size: workDetailsCache.size,
    maxSize: CACHE_MAX_SIZE,
    ttl: CACHE_TTL_MS,
  };
}

