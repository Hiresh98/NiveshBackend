import { describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import { authorize, authorizeRole } from './authorize';
import { PERMISSIONS, ROLES } from '../constants/permissions';
import { AppError } from '../utils/AppError';

function mockReqRes(user?: Request['user']): {
  req: Request;
  res: Response;
  next: NextFunction;
} {
  const req = { user } as Request;
  const res = {} as Response;
  const next = vi.fn() as unknown as NextFunction;
  return { req, res, next };
}

describe('authorize (permission guard)', () => {
  it('calls next() when all permissions are present', () => {
    const { req, res, next } = mockReqRes({
      id: 'u1',
      email: 'a@b.c',
      roles: [ROLES.SUPER_ADMIN],
      permissions: [PERMISSIONS.USER_READ, PERMISSIONS.USER_CREATE],
    });

    authorize(PERMISSIONS.USER_READ)(req, res, next);

    expect(next).toHaveBeenCalledOnce();
    expect((next as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]).toBeUndefined();
  });

  it('forwards a 403 AppError when a permission is missing', () => {
    const { req, res, next } = mockReqRes({
      id: 'u1',
      email: 'a@b.c',
      roles: [ROLES.CLIENT],
      permissions: [PERMISSIONS.DASHBOARD_VIEW],
    });

    authorize(PERMISSIONS.USER_CREATE)(req, res, next);

    const err = (next as ReturnType<typeof vi.fn>).mock.calls[0]?.[0];
    expect(err).toBeInstanceOf(AppError);
    expect(err).toMatchObject({ statusCode: 403 });
  });

  it('forwards 401 when unauthenticated', () => {
    const { req, res, next } = mockReqRes(undefined);
    authorize(PERMISSIONS.USER_READ)(req, res, next);
    expect((next as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]).toMatchObject({
      statusCode: 401,
    });
  });
});

describe('authorizeRole', () => {
  it('allows a permitted role and blocks others', () => {
    const admin = mockReqRes({
      id: 'u1',
      email: 'a@b.c',
      roles: [ROLES.SUPER_ADMIN],
      permissions: [],
    });
    authorizeRole(ROLES.SUPER_ADMIN)(admin.req, admin.res, admin.next);
    expect((admin.next as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]).toBeUndefined();

    const client = mockReqRes({
      id: 'u2',
      email: 'c@b.c',
      roles: [ROLES.CLIENT],
      permissions: [],
    });
    authorizeRole(ROLES.SUPER_ADMIN)(client.req, client.res, client.next);
    expect((client.next as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]).toMatchObject({
      statusCode: 403,
    });
  });
});
