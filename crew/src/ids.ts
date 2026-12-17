import * as crypto from "crypto";

/**
 * Computes sha256 hex hash of a string and returns the first 12 characters.
 */
export function hash12(input: string): string {
  return crypto.createHash("sha256").update(input).digest("hex").slice(0, 12);
}

/**
 * Generates mutantId as the first 12 hex characters of sha256 of:
 * file, mutator, start, end, replacement.
 */
export function generateMutantId(
  file: string,
  mutator: string,
  start: number | string,
  end: number | string,
  replacement: string
): string {
  return hash12(`${file}:${mutator}:${start}:${end}:${replacement}`);
}

/**
 * Generates store key: `${mutantId}:${srcHash12}:${testHash12}`
 */
export function generateStoreKey(
  mutantId: string,
  srcContent: string,
  testContent: string
): string {
  const srcHash12 = hash12(srcContent);
  const testHash12 = hash12(testContent);
  return `${mutantId}:${srcHash12}:${testHash12}`;
}
