# BackendApp — RBAC Platform API

Express + TypeScript + Prisma (PostgreSQL) API implementing JWT auth with
refresh-token rotation and permission-based RBAC. Clean architecture
(`route → controller → service → repository`).

See the full design in [`../docs/RBAC-SYSTEM.md`](../docs/RBAC-SYSTEM.md).

## Setup

```bash
cp .env.example .env          # set DATABASE_URL + JWT secrets
npm install
npm run prisma:generate
npm run prisma:migrate        # needs a running PostgreSQL
npm run prisma:seed           # creates roles, permissions, demo users
npm run dev                   # http://localhost:4000
```

### Seed users (password `Password123`)

| Email                  | Role            | Lands on           |
| ---------------------- | --------------- | ------------------ |
| admin@projectx.dev     | SUPER_ADMIN     | `/admin`           |
| manager@projectx.dev   | ACCOUNT_MANAGER | `/account-manager` |
| hr@projectx.dev        | HR_MANAGER      | `/hr`              |
| client@projectx.dev    | CLIENT          | `/client`          |

## Scripts

| Script                    | Purpose                                  |
| ------------------------- | ---------------------------------------- |
| `npm run dev`             | Watch-mode dev server (tsx)              |
| `npm run build`           | Compile `src` → `dist`                   |
| `npm start`               | Run compiled server                      |
| `npm run typecheck`       | Strict type-check (src + prisma + tests) |
| `npm test`                | Vitest unit tests                        |
| `npm run prisma:migrate`  | Create/apply a dev migration             |
| `npm run prisma:seed`     | Seed roles/permissions/users             |

## Layout

```
src/
├─ config/      env (zod-validated) + prisma client singleton
├─ constants/   roles, permissions, role→permission matrix (source of truth)
├─ middleware/  authenticate, authorize, validate, rateLimiter, errorHandler
├─ modules/auth controller · service (DI) · repository · zod schemas · tests
├─ utils/       jwt, password (bcrypt), AppError, asyncHandler
└─ types/       Express Request augmentation (req.user)
```

## Security

helmet · CORS allow-list (credentialed) · rate limiting (global + strict auth) ·
zod input validation · bcrypt(12) · access JWT (15m, in-memory on client) ·
refresh token (httpOnly cookie, hashed at rest, **rotated** with reuse
detection) · Prisma parameterized queries (SQL-injection safe).
