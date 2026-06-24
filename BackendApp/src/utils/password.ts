import bcrypt from 'bcryptjs';
import { randomBytes, createHash } from 'node:crypto';
import { env } from '../config/env';

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, env.BCRYPT_ROUNDS);
}

export function verifyPassword(
  plain: string,
  hash: string,
): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

/** Generate an opaque, URL-safe random token (for refresh/reset tokens). */
export function generateOpaqueToken(bytes = 48): string {
  return randomBytes(bytes).toString('base64url');
}

/**
 * Deterministic SHA-256 hash for at-rest token storage. We store only the
 * hash so a DB leak does not expose usable tokens; lookups hash the incoming
 * token and compare.
 */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
