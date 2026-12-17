# Backend handoff: Group 12 Project Portal

This frontend is finished and runs today on a **demo backend** (`js/mock-backend.js`) that stores data in the browser.
To go live, build a real API that behaves exactly like that file, then set `USE_MOCK: false` in `config.js`.

**The most reliable way to build the backend:** give the AI that builds it `js/mock-backend.js` and this file.
The mock is a complete, tested specification. Every route, rule, error message and side effect is in it,
and `tests/test-backend.js` shows the expected behaviour (77 checks). The real backend must pass the same flows.

## 1. Switching the frontend to the real API

Edit `config.js`:

```js
window.G12_CONFIG = {
  API_BASE_URL: 'https://group12-api.onrender.com', // or '' if /api is proxied on the same origin
  USE_MOCK: false,
  PATH_ROUTING: true
};
```

Then delete `js/mock-backend.js` and its `<script>` line in `index.html`.
All calls go through `js/api.js`: `fetch(API_BASE_URL + '/api' + path, { credentials: 'include' })` with JSON bodies.

## 2. Contract rules

- Base path `/api`. JSON in, JSON out.
- **Auth is a session cookie** (`HttpOnly`, `Secure`, `SameSite=None` when the API is on another origin, `SameSite=Lax` if proxied on the same origin). No tokens in JavaScript.
- Errors: HTTP status plus `{ "message": "Plain sentence a student can read", "code": "OPTIONAL_CODE" }`. The frontend shows `message` as is, so write them like the mock does.
- `401` on any non-auth route means the session ended. The frontend then sends the user to sign in.
- `403` with `code: "PASSWORD_CHANGE_REQUIRED"` for every route except `/auth/change-password`, `/auth/me`, `/auth/logout` while `mustChangePassword` is true.
- Ids are strings. Dates are `YYYY-MM-DD`, times `HH:MM`, timestamps ISO 8601 UTC.
- **CORS**: allow only `FRONTEND_ORIGIN`, with credentials.
- Hash passwords with bcrypt or argon2. The mock's hash is a demo placeholder only.
- Rate-limit `/auth/*`. The mock locks an ID for 5 minutes after 5 failed sign-ins.

## 3. Routes

Permission keys: `members.view`, `members.manage`, `admins.manage`, `equipment.manage`, `bookings.view`, `bookings.decide`, `faults.manage`, `reports.view`, `audit.view`.
Super Admin has all. Technologist always has `equipment.manage`, `bookings.view`, `bookings.decide`, `faults.manage`, `reports.view`.
Lecturers and administrators have what is stored in `users.permissions`.

| Method and path | Who | Notes |
|---|---|---|
| GET `/public/team` | anyone | `{ project, lecturer, members[{id,fullName,matric}], rules }`. Members are users with `showOnTeam` and `active`, in `order`. |
| POST `/auth/login` | anyone | `{ portal: 'member'\|'admin'\|'super', matric, firstName?, password }` returns `{ user, mustChangePassword }`. Member portal also needs a matching first name. Portal and role must match (`member`: student, technologist, lecturer. `admin`: lecturer, administrator. `super`: Super Admin only). Same generic 401 for every credential failure. |
| POST `/auth/logout`, GET `/auth/me` | signed in | `me` returns the user with `effectivePermissions[]`. |
| POST `/auth/change-password` | signed in | `{ currentPassword, newPassword }`. Min 8 chars, letters and a number. Clears `mustChangePassword`. |
| POST `/auth/recover/request` | anyone | `{ matric, firstName }`. Always the same response. Issue a 6-digit code (15 min) and notify staff with `members.manage`. **Never return the code** (the mock does so for the demo only). Deliver it by email or through an administrator. |
| POST `/auth/recover/confirm` | anyone | `{ matric, code, newPassword }` |
| GET/POST `/users`, PATCH/DELETE `/users/:id` | see rules | See section 4. |
| POST `/users/:id/reset-password` | `members.manage` or higher | Returns `{ tempPassword }` and sets `mustChangePassword`. |
| PUT `/users/:id/permissions` | Super Admin, or holder of `admins.manage` for administrators | |
| GET/POST/PATCH/DELETE `/contributors`, POST `/contributors/:id/confirm` and `/unconfirm` | **Super Admin only** | Confirm needs `receiptRef`. |
| GET `/laboratories`, POST, PATCH `/laboratories/:id` | read: any user. write: `equipment.manage` | |
| GET/POST/PATCH/DELETE `/equipment`, GET `/equipment/:id/availability?date=` | read: any. write: `equipment.manage` | Delete is refused if the item has bookings. |
| GET `/bookings?scope=mine\|all` | `all` needs `bookings.view` or `bookings.decide` | Each booking carries joined `equipment`, `user`, `decidedByName`, `overdue`. |
| POST `/bookings` | student, lecturer | Rules in section 5. |
| POST `/bookings/:id/approve` `{selfService?, note?}`, `/reject` `{reason}` | `bookings.decide` | |
| POST `/bookings/:id/cancel` | owner, or `bookings.decide` | Only PENDING or APPROVED. |
| POST `/bookings/:id/collect`, `/return` | `bookings.decide`, or the owner when `selfService` | |
| POST `/bookings/:id/inspect` `{condition: GOOD\|DAMAGED\|MISSING_PARTS, remarks}` | `bookings.decide` | Creates the return record. If not GOOD: opens a fault, takes equipment out of service, applies the penalty. |
| GET/POST `/faults`, PATCH `/faults/:id` | read: own, or all with `faults.manage` / `reports.view`. patch: `faults.manage` | |
| GET `/notifications`, POST `/notifications/read` `{ids?}` | signed in | |
| GET `/audit?q=&limit=` | `audit.view` | |
| GET/PUT `/settings` | read: any signed in. write: Super Admin | Returns `{ settings, permissionCatalog }` |
| GET `/stats/overview` | signed in | Scoped to the user's own bookings unless they hold `bookings.view` or `bookings.decide`. |

## 4. Account rules (must be enforced in the backend)

1. **Super Admin is untouchable.** Nobody, including themselves, can change the Super Admin's role, active flag, matric or permissions, or delete the account. Only Super Admin may edit their own name, email or password.
2. Only Super Admin can register lecturers, change matric numbers or delete users.
3. A user with `members.manage` can register students and technologists. A user with `admins.manage` can create administrators.
4. Non-super actors can only grant permissions **they hold themselves**, and never `admins.manage`.
5. Lecturers cannot be edited by anyone except Super Admin.
6. Deactivated users cannot sign in. A user holding collected equipment cannot be deleted.
7. New users get a random temporary password and `mustChangePassword = true`. They can sign in immediately.
8. **Payment status never affects sign in.** Contributors are a separate table.

## 5. Booking rules

- Equipment must be `AVAILABLE`. `LECTURER_ONLY` is for lecturers. `SUPERVISED` needs a `supervisor` for students.
- Purpose at least 5 characters. Date not in the past, at most `maxAdvanceDays` ahead, on a lab day. Not on a slot that has started.
- Slots must exist, be consecutive, at most `maxSlotsPerBooking`. Booking start and end are the first slot's start and last slot's end.
- **No overlap** with another booking of the same equipment on the same date whose status is PENDING, APPROVED, COLLECTED or RETURN_PENDING. Do this inside a transaction with a database lock or an exclusion constraint on `(equipment_id, date, time range)`.
- At most `maxActiveBookings` active bookings per user. Suspended users (`suspendedUntil` in the future) cannot book. Users with an overdue collected item cannot book.
- Status flow: `PENDING` to `APPROVED` or `REJECTED`. `APPROVED` to `COLLECTED`. `COLLECTED` to `RETURN_PENDING` (self-service return) or straight to `RETURNED` through inspect. `PENDING` or `APPROVED` to `CANCELLED`.
- **Overdue**: a `COLLECTED` booking is overdue once `now > end + graceMinutes`. A scheduled job (every few minutes) sets `overduePenalty`, suspends the user for `overduePenaltyDays`, and notifies the user and technologists. The mock runs this on every request.
- **Damage penalty**: inspection result DAMAGED or MISSING_PARTS suspends the user for `damagePenaltyDays`, marks equipment `UNDER_REPAIR` (damaged) or `UNAVAILABLE` (missing parts), and opens a fault with `source = INSPECTION`.

## 6. Suggested database (PostgreSQL)

```
users(id, full_name, first_name, matric UNIQUE, role, email, phone, password_hash, must_change_password, active,
      show_on_team, team_order, permissions text[], suspended_until, created_at, created_by)
contributors(id, full_name, matric, status, receipt_ref, date_added, confirmed_by, confirmed_at)
laboratories(id, code, name, location, in_charge)
equipment(id, tag UNIQUE, name, category, laboratory_id -> laboratories, description, serial, bench,
          status, condition, restriction, created_at)
time_slots(id, start_time, end_time)                  -- from settings
bookings(id, ref UNIQUE, equipment_id, user_id, date, start_time, end_time, slot_ids text[], purpose, supervisor,
         status, self_service, decided_by, decided_at, decision_note, collected_at, collected_by, returned_at,
         inspection jsonb, penalty jsonb, overdue_penalty jsonb, created_at)
equipment_returns(id, booking_id, equipment_id, returned_at, received_by, condition, remarks, fault_id)
fault_reports(id, ref UNIQUE, equipment_id, description, severity, reported_by, date_reported, status,
              remarks jsonb, resolution jsonb, booking_id, source)
notifications(id, user_id, title, message, link, read, created_at)
audit_logs(id, at, actor_id, actor_name, action, entity, entity_id, detail)
settings(single row: project_name, lecturer_in_charge_id, max_active_bookings, max_advance_days, max_slots_per_booking,
         grace_minutes, damage_penalty_days, overdue_penalty_days, strict_collection_date, lab_days int[])
sessions(...)                                         -- or a signed cookie
```

## 7. Seed data (run once, from environment variables, never from code)

| Account | Matric | Role | Initial password |
|---|---|---|---|
| BALOGUN MUSTAPHA ADEDEJI | 20240204114 | SUPER_ADMIN | `SEED_SUPER_ADMIN_PASSWORD`, `mustChangePassword = false` |
| Dr. OMILABU (first name `Omilabu`) | `LEC-001` (change if the lecturer has a staff number) | LECTURER | `Lecturer`, **`mustChangePassword = true`** |
| NUMOH EMMANUEL OLUWASEUN | 20240214099 | STUDENT | temporary, must change |
| AJAYI OLUWASEUN BEATRICE | 20240204358 | STUDENT | temporary, must change |
| ARIJE AFOLABI TIJANI | 20240214077 | STUDENT | temporary, must change |

All four group members have `showOnTeam = true`, in the order above (Emmanuel, Beatrice, Mustapha, Afolabi).
Lecturer default permissions: `members.view`, `members.manage`, `admins.manage`, `bookings.view`, `reports.view`, `audit.view`.
Add a technologist account and a few laboratories and equipment so the lab is usable. Default settings are in `seed()` inside `mock-backend.js`.

## 8. Hiding the Super Admin page

`/Adeshina` is not linked from anywhere. The page itself is only a login form. Security comes from the backend:
the `super` portal login only accepts the Super Admin, and every route checks the role on the server.
Do not rely on the URL being secret.

## 9. Deployment checklist

1. Create a Render PostgreSQL database on a **paid plan** (free databases expire).
2. Backend env vars: `DATABASE_URL`, `SESSION_SECRET` (long random), `FRONTEND_ORIGIN`, `NODE_ENV=production`, `SEED_SUPER_ADMIN_PASSWORD`, `SEED_LECTURER_TEMP_PASSWORD`.
3. Build command runs migrations. Start command runs the server. Add `/api/health` for Render's health check.
4. Frontend: Static Site. Publish directory is the repo root, with the rewrite `/* -> /index.html` (already in `render.yaml` and `_redirects`).
5. Update `config.js` with the API URL and `USE_MOCK: false`. Redeploy the static site.
6. Sign in as Super Admin, change nothing else, then test the flows in `README.md`.
