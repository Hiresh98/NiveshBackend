import { prisma } from '../../config/prisma';
import type { PermissionKey, RoleKey } from '../../constants/permissions';

export interface UserWithAccess {
  id: string;
  email: string;
  passwordHash: string;
  firstName: string;
  lastName: string;
  isActive: boolean;
  roles: RoleKey[];
  permissions: PermissionKey[];
}

export interface StoredRefreshToken {
  id: string;
  userId: string;
  expiresAt: Date;
  revokedAt: Date | null;
}

/**
 * Persistence boundary for auth. Defined as an interface so the service can be
 * unit-tested against an in-memory fake (Dependency Inversion).
 */
export interface AuthRepository {
  findUserByEmail(email: string): Promise<UserWithAccess | null>;
  findUserById(id: string): Promise<UserWithAccess | null>;
  updateUserPassword(userId: string, passwordHash: string): Promise<void>;

  createRefreshToken(input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
    createdByIp?: string;
  }): Promise<{ id: string }>;
  findRefreshTokenByHash(
    tokenHash: string,
  ): Promise<StoredRefreshToken | null>;
  revokeRefreshToken(id: string, replacedById?: string): Promise<void>;
  revokeAllUserRefreshTokens(userId: string): Promise<void>;

  createPasswordReset(input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<void>;
  findValidPasswordReset(
    tokenHash: string,
  ): Promise<{ id: string; userId: string } | null>;
  markPasswordResetUsed(id: string): Promise<void>;
}

function flatten(user: {
  id: string;
  email: string;
  passwordHash: string;
  firstName: string;
  lastName: string;
  isActive: boolean;
  roles: { role: { key: string; permissions: { permission: { key: string } }[] } }[];
}): UserWithAccess {
  const roles = user.roles.map((ur) => ur.role.key as RoleKey);
  const permissions = Array.from(
    new Set(
      user.roles.flatMap((ur) =>
        ur.role.permissions.map((rp) => rp.permission.key as PermissionKey),
      ),
    ),
  );
  return {
    id: user.id,
    email: user.email,
    passwordHash: user.passwordHash,
    firstName: user.firstName,
    lastName: user.lastName,
    isActive: user.isActive,
    roles,
    permissions,
  };
}

const userAccessInclude = {
  roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } },
} as const;

export const authRepository: AuthRepository = {
  async findUserByEmail(email) {
    const user = await prisma.user.findUnique({
      where: { email },
      include: userAccessInclude,
    });
    return user ? flatten(user) : null;
  },

  async findUserById(id) {
    const user = await prisma.user.findUnique({
      where: { id },
      include: userAccessInclude,
    });
    return user ? flatten(user) : null;
  },

  async updateUserPassword(userId, passwordHash) {
    await prisma.user.update({ where: { id: userId }, data: { passwordHash } });
  },

  async createRefreshToken(input) {
    const created = await prisma.refreshToken.create({
      data: {
        userId: input.userId,
        tokenHash: input.tokenHash,
        expiresAt: input.expiresAt,
        createdByIp: input.createdByIp ?? null,
      },
      select: { id: true },
    });
    return created;
  },

  async findRefreshTokenByHash(tokenHash) {
    return prisma.refreshToken.findUnique({
      where: { tokenHash },
      select: { id: true, userId: true, expiresAt: true, revokedAt: true },
    });
  },

  async revokeRefreshToken(id, replacedById) {
    await prisma.refreshToken.update({
      where: { id },
      data: { revokedAt: new Date(), replacedById: replacedById ?? null },
    });
  },

  async revokeAllUserRefreshTokens(userId) {
    await prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  },

  async createPasswordReset(input) {
    await prisma.passwordReset.create({
      data: {
        userId: input.userId,
        tokenHash: input.tokenHash,
        expiresAt: input.expiresAt,
      },
    });
  },

  async findValidPasswordReset(tokenHash) {
    const reset = await prisma.passwordReset.findUnique({
      where: { tokenHash },
      select: { id: true, userId: true, usedAt: true, expiresAt: true },
    });
    if (!reset || reset.usedAt || reset.expiresAt < new Date()) {
      return null;
    }
    return { id: reset.id, userId: reset.userId };
  },

  async markPasswordResetUsed(id) {
    await prisma.passwordReset.update({
      where: { id },
      data: { usedAt: new Date() },
    });
  },
};
