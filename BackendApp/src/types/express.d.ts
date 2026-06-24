import type { PermissionKey, RoleKey } from '../constants/permissions';

export interface AuthenticatedUser {
  id: string;
  email: string;
  roles: RoleKey[];
  permissions: PermissionKey[];
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export {};
