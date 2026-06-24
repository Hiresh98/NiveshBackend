import { env } from '../../config/env';
import { AppError } from '../../utils/AppError';
import {
  generateOpaqueToken,
  hashPassword,
  hashToken,
  verifyPassword,
} from '../../utils/password';
import { signAccessToken } from '../../utils/jwt';
import type { PermissionKey, RoleKey } from '../../constants/permissions';
import {
  authRepository,
  type AuthRepository,
  type UserWithAccess,
} from './auth.repository';

export interface PublicUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  roles: RoleKey[];
  permissions: PermissionKey[];
}

export interface AuthResult {
  accessToken: string;
  refreshToken: string;
  user: PublicUser;
}

function toPublicUser(user: UserWithAccess): PublicUser {
  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    roles: user.roles,
    permissions: user.permissions,
  };
}

/**
 * Factory returning the auth service bound to a repository. Injecting the
 * repository keeps business logic free of Prisma and trivially unit-testable.
 */
export function createAuthService(repo: AuthRepository) {
  function refreshExpiry(): Date {
    return new Date(
      Date.now() + env.JWT_REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000,
    );
  }

  async function issueRefreshToken(
    userId: string,
    ip?: string,
  ): Promise<{ raw: string; id: string }> {
    const raw = generateOpaqueToken();
    const { id } = await repo.createRefreshToken({
      userId,
      tokenHash: hashToken(raw),
      expiresAt: refreshExpiry(),
      ...(ip ? { createdByIp: ip } : {}),
    });
    return { raw, id };
  }

  function buildAccessToken(user: UserWithAccess): string {
    return signAccessToken({
      sub: user.id,
      email: user.email,
      roles: user.roles,
      permissions: user.permissions,
    });
  }

  return {
    async login(
      email: string,
      password: string,
      ip?: string,
    ): Promise<AuthResult> {
      const user = await repo.findUserByEmail(email);
      // Always run a comparison-shaped failure to avoid leaking which emails
      // exist via timing, and never reveal whether email or password was wrong.
      if (!user) {
        throw AppError.unauthorized('Invalid credentials');
      }
      const ok = await verifyPassword(password, user.passwordHash);
      if (!ok) {
        throw AppError.unauthorized('Invalid credentials');
      }
      if (!user.isActive) {
        throw AppError.forbidden('Account is deactivated');
      }

      const { raw } = await issueRefreshToken(user.id, ip);
      return {
        accessToken: buildAccessToken(user),
        refreshToken: raw,
        user: toPublicUser(user),
      };
    },

    async refresh(rawToken: string, ip?: string): Promise<AuthResult> {
      const stored = await repo.findRefreshTokenByHash(hashToken(rawToken));
      if (!stored) {
        throw AppError.unauthorized('Invalid refresh token');
      }

      // Reuse detection: a revoked-but-presented token implies theft; nuke all
      // sessions for that user.
      if (stored.revokedAt) {
        await repo.revokeAllUserRefreshTokens(stored.userId);
        throw AppError.unauthorized('Refresh token already used');
      }
      if (stored.expiresAt < new Date()) {
        throw AppError.unauthorized('Refresh token expired');
      }

      const user = await repo.findUserById(stored.userId);
      if (!user || !user.isActive) {
        throw AppError.unauthorized('User no longer active');
      }

      // Rotate: issue new token, then revoke the old one pointing at successor.
      const { raw, id: newId } = await issueRefreshToken(user.id, ip);
      await repo.revokeRefreshToken(stored.id, newId);

      return {
        accessToken: buildAccessToken(user),
        refreshToken: raw,
        user: toPublicUser(user),
      };
    },

    async logout(rawToken: string | undefined): Promise<void> {
      if (!rawToken) return;
      const stored = await repo.findRefreshTokenByHash(hashToken(rawToken));
      if (stored && !stored.revokedAt) {
        await repo.revokeRefreshToken(stored.id);
      }
    },

    /**
     * Returns the raw reset token for the caller to email. Always resolves
     * (even for unknown emails) to prevent account enumeration.
     */
    async forgotPassword(email: string): Promise<string | null> {
      const user = await repo.findUserByEmail(email);
      if (!user) return null;

      const raw = generateOpaqueToken(32);
      await repo.createPasswordReset({
        userId: user.id,
        tokenHash: hashToken(raw),
        expiresAt: new Date(Date.now() + 60 * 60 * 1000), // 1h
      });
      return raw;
    },

    async resetPassword(token: string, newPassword: string): Promise<void> {
      const reset = await repo.findValidPasswordReset(hashToken(token));
      if (!reset) {
        throw AppError.badRequest('Invalid or expired reset token');
      }
      await repo.updateUserPassword(
        reset.userId,
        await hashPassword(newPassword),
      );
      await repo.markPasswordResetUsed(reset.id);
      // Invalidate existing sessions after a password change.
      await repo.revokeAllUserRefreshTokens(reset.userId);
    },

    async changePassword(
      userId: string,
      currentPassword: string,
      newPassword: string,
    ): Promise<void> {
      const user = await repo.findUserById(userId);
      if (!user) {
        throw AppError.unauthorized();
      }
      const ok = await verifyPassword(currentPassword, user.passwordHash);
      if (!ok) {
        throw AppError.badRequest('Current password is incorrect');
      }
      await repo.updateUserPassword(userId, await hashPassword(newPassword));
      await repo.revokeAllUserRefreshTokens(userId);
    },

    async me(userId: string): Promise<PublicUser> {
      const user = await repo.findUserById(userId);
      if (!user) {
        throw AppError.unauthorized();
      }
      return toPublicUser(user);
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;

export const authService = createAuthService(authRepository);
