# Group 12 Project Portal — Backend API

Production backend for the SEN 311 Laboratory Equipment Booking System.

- **Stack:** Node.js, Express, Prisma, Supabase PostgreSQL, Argon2id, HttpOnly session cookies
- **No contribution / payment features** — those were removed by design
- Matches the API contract in the frontend `BACKEND_HANDOFF.md` (minus contributors)

## Quick start (local)

1. Copy `.env.example` to `.env` and fill in values.
2. Create a Supabase project → Project Settings → Database → connection strings.
   - Use the **Transaction** pooler URL for `DATABASE_URL` (port 6543, `?pgbouncer=true`)
   - Use the **Session** or direct URL for `DIRECT_URL` (port 5432)
3. Install and set up:

```bash
npm install
npx prisma migrate deploy
node prisma/seed.js
npm start
```

Health check: `GET /api/health`

## Seed accounts

| Role | Matric | Notes |
|------|--------|-------|
| SUPER_ADMIN | `20240204114` | BALOGUN MUSTAPHA ADEDEJI — password from `SEED_SUPER_ADMIN_PASSWORD` |
| LECTURER | `LEC-001` | Dr. Omilabu — password from `SEED_LECTURER_TEMP_PASSWORD`, **must change on first login** |
| TECHNOLOGIST | `TECH-001` | password from `SEED_TECH_PASSWORD` |
| STUDENT | `20240214099` | NUMOH EMMANUEL OLUWASEUN |
| STUDENT | `20240204358` | AJAYI OLUWASEUN BEATRICE |
| STUDENT | `20240214077` | ARIJE AFOLABI TIJANI |

All four official group members appear on the public team section.

## Deploy on Render

1. Push this folder to a GitHub repository.
2. Create a **Web Service** on Render, connect the repo.
3. **Build command:** `npm install && npx prisma generate && npx prisma migrate deploy && node prisma/seed.js`
4. **Start command:** `npm start`
5. **Health check path:** `/api/health`
6. Set environment variables (from `.env.example`):

   - `NODE_ENV=production`
   - `PORT` (Render sets this automatically)
   - `DATABASE_URL` / `DIRECT_URL` (Supabase)
   - `SESSION_SECRET` (long random string)
   - `FRONTEND_ORIGIN` (your static site URL, no trailing slash)
   - `SEED_SUPER_ADMIN_PASSWORD`, `SEED_LECTURER_TEMP_PASSWORD`, etc.

7. After the API is live, update the frontend `config.js`:

```js
window.G12_CONFIG = {
  API_BASE_URL: 'https://YOUR-API.onrender.com',
  USE_MOCK: false,
  PATH_ROUTING: true
};
```

Redeploy the static frontend. Remove or leave `js/mock-backend.js` unused.

## Security notes

- Passwords hashed with **Argon2id**
- Sessions stored server-side; cookie is `HttpOnly`, `Secure`, `SameSite=None` in production
- Login rate limiting + temporary lockout after 5 failures
- Super Admin account cannot be deleted, demoted, or deactivated by anyone
- All permission checks enforced on the server
- No database credentials or service keys in frontend code
- Contribution / payment endpoints and tables are **not implemented**

## API surface

See `BACKEND_HANDOFF.md` in the frontend package. Implemented groups:

- `GET /api/public/team`
- `/api/auth/*` (login, logout, me, change-password, recover)
- `/api/users` CRUD + reset-password + permissions
- `/api/laboratories`, `/api/equipment` (+ availability)
- `/api/bookings` full workflow (request → approve/reject → collect → return → inspect)
- `/api/faults`
- `/api/notifications`, `/api/audit`, `/api/settings`, `/api/stats/overview`
- `GET /api/health`

**Not implemented (intentionally):** all `/api/contributors*` routes.

## Double-booking prevention

Booking creation runs inside a Prisma interactive transaction that re-reads active bookings for the same equipment and date and rejects overlapping time ranges before insert.

## Overdue handling

A lightweight sweep runs on API requests: collected bookings past `end + graceMinutes` receive an overdue penalty, the user is suspended for `overduePenaltyDays`, and notifications are sent.
