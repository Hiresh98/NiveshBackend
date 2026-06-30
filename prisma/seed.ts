import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import {
  PERMISSIONS,
  ROLES,
  ROLE_PERMISSIONS,
  type RoleKey,
} from '../src/constants/permissions';

const prisma = new PrismaClient();

const ROLE_META: Record<RoleKey, { name: string; description: string }> = {
  [ROLES.SUPER_ADMIN]: {
    name: 'Super Admin',
    description: 'Full system access',
  },
  [ROLES.ACCOUNT_MANAGER]: {
    name: 'Account Manager',
    description: 'Clients, projects, revenue',
  },
  [ROLES.HR_MANAGER]: {
    name: 'HR Manager',
    description: 'Employees, attendance, leave, payroll',
  },
  [ROLES.CLIENT]: {
    name: 'Client',
    description: 'Self-service client portal',
  },
};

const SEED_USERS: Array<{
  email: string;
  firstName: string;
  lastName: string;
  role: RoleKey;
}> = [
  { email: 'admin@projectx.dev', firstName: 'Super', lastName: 'Admin', role: ROLES.SUPER_ADMIN },
  { email: 'manager@projectx.dev', firstName: 'Account', lastName: 'Manager', role: ROLES.ACCOUNT_MANAGER },
  { email: 'hr@projectx.dev', firstName: 'HR', lastName: 'Manager', role: ROLES.HR_MANAGER },
  { email: 'client@projectx.dev', firstName: 'Client', lastName: 'User', role: ROLES.CLIENT },
];

const DEFAULT_PASSWORD = 'Password123';

async function main(): Promise<void> {
  // 1) Permissions
  const allPermissions = Object.values(PERMISSIONS);
  await Promise.all(
    allPermissions.map((key) =>
      prisma.permission.upsert({
        where: { key },
        update: {},
        create: { key },
      }),
    ),
  );
  const permissionRows = await prisma.permission.findMany();
  const permIdByKey = new Map(permissionRows.map((p) => [p.key, p.id]));

  // 2) Roles + role→permission mapping
  for (const roleKey of Object.values(ROLES)) {
    const meta = ROLE_META[roleKey];
    const role = await prisma.role.upsert({
      where: { key: roleKey },
      update: { name: meta.name, description: meta.description },
      create: { key: roleKey, name: meta.name, description: meta.description },
    });

    const desiredPerms = ROLE_PERMISSIONS[roleKey];
    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    await prisma.rolePermission.createMany({
      data: desiredPerms
        .map((pk) => permIdByKey.get(pk))
        .filter((id): id is string => Boolean(id))
        .map((permissionId) => ({ roleId: role.id, permissionId })),
      skipDuplicates: true,
    });
  }

  const roleRows = await prisma.role.findMany();
  const roleIdByKey = new Map(roleRows.map((r) => [r.key, r.id]));

  // 3) One user per role
  const passwordHash = await bcrypt.hash(DEFAULT_PASSWORD, 12);
  for (const u of SEED_USERS) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: { firstName: u.firstName, lastName: u.lastName, isActive: true },
      create: {
        email: u.email,
        passwordHash,
        firstName: u.firstName,
        lastName: u.lastName,
      },
    });
    const roleId = roleIdByKey.get(u.role);
    if (roleId) {
      await prisma.userRole.upsert({
        where: { userId_roleId: { userId: user.id, roleId } },
        update: {},
        create: { userId: user.id, roleId },
      });
    }
  }

  // eslint-disable-next-line no-console
  console.log('✅ Seed complete. Users (password "%s"):', DEFAULT_PASSWORD);
  // eslint-disable-next-line no-console
  console.table(SEED_USERS.map(({ email, role }) => ({ email, role })));
}

main()
  .catch((err) => {
    // eslint-disable-next-line no-console
    console.error(err);
    process.exit(1);
  })
  .finally(() => void prisma.$disconnect());
