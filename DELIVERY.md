# Group 12 — Complete Backend Delivery

## What was delivered

### 1. Backend (`group12-backend/`)

A full Node.js + Express + Prisma API against **Supabase PostgreSQL**:

| Area | Status |
|------|--------|
| Auth (login / logout / me / change-password / recovery) | Implemented |
| HttpOnly session cookies + Argon2id | Implemented |
| Login rate limit + lockout after 5 failures | Implemented |
| Super Admin protection (cannot delete / demote / deactivate) | Implemented |
| Users CRUD, permissions, password reset | Implemented |
| Laboratories & equipment + availability | Implemented |
| Full booking workflow (request → approve/reject → collect → return → inspect) | Implemented |
| Double-booking prevention (transactional overlap check) | Implemented |
| Fault reports | Implemented |
| Notifications, audit log, settings, stats | Implemented |
| Overdue penalty sweep | Implemented |
| Seed accounts (Super Admin, Lecturer, Technologist, 4 group members) | Implemented |
| Health endpoint for Render | Implemented |
| **Contributors / payments** | **Intentionally not implemented** |

### 2. Frontend updates (`group12-portal/`)

- Contributors navigation item removed from Super Admin sidebar
- Contributors overview tile removed
- Contributors page replaced with a “feature removed” notice
- Super Admin sign-in blurb no longer mentions contributors
- Design, colours, typography and layouts **unchanged**

### 3. Seed accounts

| Matric | Role | Password source |
|--------|------|-----------------|
| `20240204114` | SUPER_ADMIN (BALOGUN MUSTAPHA ADEDEJI) | `SEED_SUPER_ADMIN_PASSWORD` |
| `LEC-001` | LECTURER (Dr. Omilabu) — must change password | `SEED_LECTURER_TEMP_PASSWORD` |
| `TECH-001` | TECHNOLOGIST | `SEED_TECH_PASSWORD` |
| `20240214099` | STUDENT (NUMOH EMMANUEL OLUWASEUN) | `SEED_STUDENT_PASSWORD` |
| `20240204358` | STUDENT (AJAYI OLUWASEUN BEATRICE) | `SEED_STUDENT_PASSWORD` |
| `20240214077` | STUDENT (ARIJE AFOLABI TIJANI) | `SEED_STUDENT_PASSWORD` |

All four group members have `showOnTeam = true` and appear on `GET /api/public/team`.

## Deploy steps

### A. Supabase

1. Create a project.
2. Copy **Transaction pooler** URL → `DATABASE_URL` (add `?pgbouncer=true` if needed).
3. Copy **Direct / session** URL → `DIRECT_URL`.

### B. Backend on Render

1. New **Web Service** from the `group12-backend` repo folder.
2. Build: `npm install && npx prisma generate && npx prisma migrate deploy && node prisma/seed.js`
3. Start: `npm start`
4. Health check: `/api/health`
5. Env vars from `group12-backend/.env.example`.

### C. Frontend

1. In `group12-portal/config.js` set:

```js
API_BASE_URL: 'https://YOUR-API.onrender.com',
USE_MOCK: false,
```

2. Deploy as a Render **Static Site** (publish directory = repo root of the frontend). SPA rewrite `/* → /index.html` is already in `render.yaml` / `_redirects`.

## What you must verify before the presentation

Because this environment does not have your Supabase credentials, the API was **not live-tested against a real database here**. After you deploy:

1. `GET /api/health` → `{ ok: true }`
2. Sign in at `/Adeshina` as Super Admin
3. Sign in as Lecturer at `/Group-12-admin`, change password
4. Register a student → appears on public team page
5. Student books equipment → technologist approves → collect → return → inspect
6. Attempt overlapping booking → refused
7. Confirm Super Admin cannot be deleted or demoted
8. Confirm **no Contributors menu** exists

## Known limits / honesty

- The original `tests/test-backend.js` (77 checks) targets the **in-browser mock**. A small integration smoke test is included under `group12-backend/tests/`; run it with `RUN_INTEGRATION=1` against a live API.
- Password recovery issues a code to administrators via in-app notifications (not email). In development the code is also logged to the server console.
- CSRF is mitigated by SameSite cookies + CORS origin restriction. For same-site deployments use `SameSite=Lax` (automatic when not production cross-origin).
- Exclusion constraints at the PostgreSQL level for time ranges are approximated with transactional re-reads; for extreme concurrency you can add a GiST exclusion constraint later.

## File layout

```
artifacts/
  group12-backend/     ← deploy this as the API
  group12-portal/      ← existing frontend (updated, no redesign)
  DELIVERY.md          ← this file
```
