/**
 * Mock for crypto-random-string package
 * Returns a predictable string for testing
 */
export default function cryptoRandomString(options: {length: number}): string {
  return 'a'.repeat(options.length);
}

