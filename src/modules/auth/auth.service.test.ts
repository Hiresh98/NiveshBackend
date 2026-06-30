import { beforeEach, describe, expect, it } from 'vitest';
import bcrypt from 'bcryptjs';
import { createAuthService } from './auth.service';
import type {
  AuthRepository,
  StoredRefreshToken,
  UserWithAccess,
} from './auth.repository';
import { hashToken } from '../../utils/password';
import { ROLES, PERMISSIONS } from '../../constants/permissions';

/** Minimal in-memory repository for fast, DB-free service tests. */
function createFakeRepo(seedUser?: Partial<UserWithAccess>): {
  repo: AuthRepository;
  state: {
    refreshTokens: Map<string, StoredRefreshToken & { tokenHash: string }>;
    resets: Map<string, { id: string; userId: string; usedAt: Date | null; expiresAt: Date }>;
    passwordByUser: Map<string, string>;
  };
} {
  const user: UserWithAccess = {
    id: 'user-1',
    email: 'admin@projectx.dev',
    passwordHash: bcrypt.hashSync('Password123', 10),
    firstName: 'Super',
    lastName: 'Admin',
    isActive: true,
    roles: [ROLES.SUPER_ADMIN],
    permissions: [PERMISSIONS.USER_READ, PERMISSIONS.DASHBOARD_VIEW],
    ...seedUser,
  };

  const refreshTokens = new Map<
    string,
    StoredRefreshToken & { tokenHash: string }
  >();
  const resets = new Map<
    string,
    { id: string; userId: string; usedAt: Date | null; expiresAt: Date }
  >();
  const passwordByUser = new Map<string, string>([[user.id, user.passwordHash]]);
  let counter = 0;

  const repo: AuthRepository = {
    async findUserByEmail(email) {
      return email === user.email
        ? { ...user, passwordHash: passwordByUser.get(user.id)! }
        : null;
    },
    async findUserById(id) {
      return id === user.id
        ? { ...user, passwordHash: passwordByUser.get(user.id)! }
        : null;
    },
    async updateUserPassword(userId, passwordHash) {
      passwordByUser.set(userId, passwordHash);
    },
    async createRefreshToken(input) {
      const id = `rt-${++counter}`;
      refreshTokens.set(id, {
        id,
        userId: input.userId,
        tokenHash: input.tokenHash,
        expiresAt: input.expiresAt,
        revokedAt: null,
      });
      return { id };
    },
    async findRefreshTokenByHash(tokenHash) {
      for (const t of refreshTokens.values()) {
        if (t.tokenHash === tokenHash) return t;
      }
      return null;
    },
    async revokeRefreshToken(id) {
      const t = refreshTokens.get(id);
      if (t) t.revokedAt = new Date();
    },
    async revokeAllUserRefreshTokens(userId) {
      for (const t of refreshTokens.values()) {
        if (t.userId === userId) t.revokedAt = new Date();
      }
    },
    async createPasswordReset(input) {
      const id = `pr-${++counter}`;
      resets.set(input.tokenHash, {
        id,
        userId: input.userId,
        usedAt: null,
        expiresAt: input.expiresAt,
      });
    },
    async findValidPasswordReset(tokenHash) {
      const r = resets.get(tokenHash);
      if (!r || r.usedAt || r.expiresAt < new Date()) return null;
      return { id: r.id, userId: r.userId };
    },
    async markPasswordResetUsed(id) {
      for (const r of resets.values()) {
        if (r.id === id) r.usedAt = new Date();
      }
    },
  };

  return { repo, state: { refreshTokens, resets, passwordByUser } };
}

describe('authService', () => {
  let fake: ReturnType<typeof createFakeRepo>;
  let service: ReturnType<typeof createAuthService>;

  beforeEach(() => {
    fake = createFakeRepo();
    service = createAuthService(fake.repo);
  });

  describe('login', () => {
    it('returns tokens + user on valid credentials', async () => {
      const result = await service.login('admin@projectx.dev', 'Password123');
      expect(result.accessToken).toBeTypeOf('string');
      expect(result.refreshToken).toBeTypeOf('string');
      expect(result.user.email).toBe('admin@projectx.dev');
      expect(result.user.permissions).toContain(PERMISSIONS.USER_READ);
      expect(fake.state.refreshTokens.size).toBe(1);
    });

    it('rejects wrong password with 401', async () => {
      await expect(
        service.login('admin@projectx.dev', 'wrong'),
      ).rejects.toMatchObject({ statusCode: 401 });
    });

    it('rejects unknown email with 401', async () => {
      await expect(
        service.login('nobody@projectx.dev', 'Password123'),
      ).rejects.toMatchObject({ statusCode: 401 });
    });

    it('rejects deactivated account with 403', async () => {
      fake = createFakeRepo({ isActive: false });
      service = createAuthService(fake.repo);
      await expect(
        service.login('admin@projectx.dev', 'Password123'),
      ).rejects.toMatchObject({ statusCode: 403 });
    });
  });

  describe('refresh', () => {
    it('rotates the refresh token and revokes the old one', async () => {
      const { refreshToken } = await service.login(
        'admin@projectx.dev',
        'Password123',
      );
      const next = await service.refresh(refreshToken);

      expect(next.refreshToken).not.toBe(refreshToken);
      // Old token is now revoked.
      const old = fake.state.refreshTokens.get('rt-1');
      expect(old?.revokedAt).not.toBeNull();
      expect(fake.state.refreshTokens.size).toBe(2);
    });

    it('detects reuse: presenting a revoked token nukes all sessions', async () => {
      const { refreshToken } = await service.login(
        'admin@projectx.dev',
        'Password123',
      );
      await service.refresh(refreshToken); // revokes rt-1

      await expect(service.refresh(refreshToken)).rejects.toMatchObject({
        statusCode: 401,
      });
      // All tokens for the user are revoked after reuse detection.
      for (const t of fake.state.refreshTokens.values()) {
        expect(t.revokedAt).not.toBeNull();
      }
    });

    it('rejects an unknown refresh token', async () => {
      await expect(service.refresh('does-not-exist')).rejects.toMatchObject({
        statusCode: 401,
      });
    });
  });

  describe('changePassword', () => {
    it('rejects an incorrect current password', async () => {
      await expect(
        service.changePassword('user-1', 'wrong', 'NewPassword123'),
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    it('updates the password and revokes sessions', async () => {
      const { refreshToken } = await service.login(
        'admin@projectx.dev',
        'Password123',
      );
      await service.changePassword('user-1', 'Password123', 'NewPassword123');

      // Old sessions revoked.
      const old = await fake.repo.findRefreshTokenByHash(hashToken(refreshToken));
      expect(old?.revokedAt).not.toBeNull();
      // New password works.
      await expect(
        service.login('admin@projectx.dev', 'NewPassword123'),
      ).resolves.toBeTruthy();
    });
  });

  describe('password reset', () => {
    it('issues a token and resets the password', async () => {
      const token = await service.forgotPassword('admin@projectx.dev');
      expect(token).toBeTypeOf('string');

      await service.resetPassword(token as string, 'BrandNew123');
      await expect(
        service.login('admin@projectx.dev', 'BrandNew123'),
      ).resolves.toBeTruthy();
    });

    it('returns null for unknown email (no enumeration)', async () => {
      const token = await service.forgotPassword('nobody@projectx.dev');
      expect(token).toBeNull();
    });

    it('rejects an invalid reset token', async () => {
      await expect(
        service.resetPassword('invalid', 'BrandNew123'),
      ).rejects.toMatchObject({ statusCode: 400 });
    });
  });
});
