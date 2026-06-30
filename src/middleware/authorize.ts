import type { RequestHandler } from 'express';
import { AppError } from '../utils/AppError';
import type { PermissionKey, RoleKey } from '../constants/permissions';

/**
 * Permission-based guard. Requires the authenticated user to hold ALL of the
 * given permissions. Permission checks are preferred over role checks because
 * they decouple access from org structure (roles can be re-mapped freely).
 *
 * Must run after `authenticate`.
 */
export function authorize(
  ...required: PermissionKey[]
): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) {
      return next(AppError.unauthorized());
    }
    const granted = new Set(req.user.permissions);
    const missing = required.filter((p) => !granted.has(p));
    if (missing.length > 0) {
      return next(
        AppError.forbidden(`Missing permission(s): ${missing.join(', ')}`),
      );
    }
    return next();
  };
}

/** Role-based guard for coarse `/admin`, `/hr` style gating. */
export function authorizeRole(...allowed: RoleKey[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) {
      return next(AppError.unauthorized());
    }
    const hasRole = req.user.roles.some((r) => allowed.includes(r));
    if (!hasRole) {
      return next(AppError.forbidden('Role not permitted for this resource'));
    }
    return next();
  };
}
