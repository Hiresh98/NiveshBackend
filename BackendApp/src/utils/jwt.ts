import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';
import type { PermissionKey, RoleKey } from '../constants/permissions';

export interface AccessTokenPayload {
  sub: string; // user id
  email: string;
  roles: RoleKey[];
  permissions: PermissionKey[];
}

export function signAccessToken(payload: AccessTokenPayload): string {
  const options: SignOptions = {
    expiresIn: env.JWT_ACCESS_TTL as SignOptions['expiresIn'],
  };
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, options);
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  // Throws on invalid/expired token; callers translate to 401.
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET);
  return decoded as AccessTokenPayload;
}
