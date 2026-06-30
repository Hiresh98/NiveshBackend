/**
 * Canonical RBAC definitions — the single source of truth for roles,
 * permissions, and their mapping. The seed script materializes these into the
 * database; middleware enforces them; the frontend mirrors the keys for UX.
 */

export const ROLES = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  ACCOUNT_MANAGER: 'ACCOUNT_MANAGER',
  HR_MANAGER: 'HR_MANAGER',
  CLIENT: 'CLIENT',
} as const;

export type RoleKey = (typeof ROLES)[keyof typeof ROLES];

export const PERMISSIONS = {
  DASHBOARD_VIEW: 'dashboard:view',

  USER_READ: 'user:read',
  USER_CREATE: 'user:create',
  USER_UPDATE: 'user:update',
  USER_DELETE: 'user:delete',

  ROLE_READ: 'role:read',
  ROLE_UPDATE: 'role:update',

  SETTINGS_MANAGE: 'settings:manage',
  AUDIT_READ: 'audit:read',
  REPORT_READ: 'report:read',

  CLIENT_READ: 'client:read',
  CLIENT_CREATE: 'client:create',
  CLIENT_UPDATE: 'client:update',

  PROJECT_READ: 'project:read',
  PROJECT_CREATE: 'project:create',
  PROJECT_UPDATE: 'project:update',

  REVENUE_READ: 'revenue:read',
  TASK_READ: 'task:read',
  TASK_CREATE: 'task:create',
  TASK_UPDATE: 'task:update',

  EMPLOYEE_READ: 'employee:read',
  EMPLOYEE_CREATE: 'employee:create',
  EMPLOYEE_UPDATE: 'employee:update',

  ATTENDANCE_READ: 'attendance:read',
  ATTENDANCE_MANAGE: 'attendance:manage',

  LEAVE_READ: 'leave:read',
  LEAVE_APPROVE: 'leave:approve',
  LEAVE_REJECT: 'leave:reject',

  RECRUITMENT_MANAGE: 'recruitment:manage',
  PAYROLL_READ: 'payroll:read',

  DOCUMENT_READ: 'document:read',
  DOCUMENT_UPLOAD: 'document:upload',
  DOCUMENT_DOWNLOAD: 'document:download',

  TICKET_READ: 'ticket:read',
  TICKET_CREATE: 'ticket:create',

  INVOICE_READ: 'invoice:read',
} as const;

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

const P = PERMISSIONS;

/** Role → permission mapping. Tweaking access = editing this table + reseed. */
export const ROLE_PERMISSIONS: Record<RoleKey, PermissionKey[]> = {
  [ROLES.SUPER_ADMIN]: Object.values(P), // full access

  [ROLES.ACCOUNT_MANAGER]: [
    P.DASHBOARD_VIEW,
    P.REPORT_READ,
    P.CLIENT_READ,
    P.CLIENT_CREATE,
    P.CLIENT_UPDATE,
    P.PROJECT_READ,
    P.PROJECT_CREATE,
    P.PROJECT_UPDATE,
    P.REVENUE_READ,
    P.TASK_READ,
    P.TASK_CREATE,
    P.TASK_UPDATE,
    P.DOCUMENT_READ,
    P.DOCUMENT_UPLOAD,
    P.DOCUMENT_DOWNLOAD,
    P.TICKET_READ,
    P.TICKET_CREATE,
    P.INVOICE_READ,
  ],

  [ROLES.HR_MANAGER]: [
    P.DASHBOARD_VIEW,
    P.REPORT_READ,
    P.EMPLOYEE_READ,
    P.EMPLOYEE_CREATE,
    P.EMPLOYEE_UPDATE,
    P.ATTENDANCE_READ,
    P.ATTENDANCE_MANAGE,
    P.LEAVE_READ,
    P.LEAVE_APPROVE,
    P.LEAVE_REJECT,
    P.RECRUITMENT_MANAGE,
    P.PAYROLL_READ,
  ],

  [ROLES.CLIENT]: [
    P.DASHBOARD_VIEW,
    P.PROJECT_READ,
    P.DOCUMENT_READ,
    P.DOCUMENT_UPLOAD,
    P.DOCUMENT_DOWNLOAD,
    P.TICKET_READ,
    P.TICKET_CREATE,
    P.INVOICE_READ,
  ],
};

/** Default landing route per role (used for post-login redirect). */
export const ROLE_HOME_ROUTE: Record<RoleKey, string> = {
  [ROLES.SUPER_ADMIN]: '/admin',
  [ROLES.ACCOUNT_MANAGER]: '/account-manager',
  [ROLES.HR_MANAGER]: '/hr',
  [ROLES.CLIENT]: '/client',
};
