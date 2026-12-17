# Group 12 Project Portal

Departmental Laboratory Equipment Booking System. SEN 311, Group 12. Lecturer in charge: Dr. Omilabu.

This folder is the **complete frontend**: landing page, sign in pages, and dashboards for Super Admin, lecturer and administrators, laboratory technologists and students. It is plain HTML, CSS and JavaScript, with no build step.

It currently runs on a **demo backend inside the browser**, so you can click through every feature today. The real backend is built separately. See `BACKEND_HANDOFF.md`.

## Run it

Open `index.html` in a browser (links then use `#/...`), or serve the folder:

```
npx serve .          # or: python3 -m http.server 8080
```

When served over http(s), clean URLs work: `/Adeshina`, `/Group-12-admin`, `/login`.
On a static host, the rewrite `/* -> /index.html` is needed. It is already set in `render.yaml` and `_redirects`.

## Pages

| Address | Who | Notes |
|---|---|---|
| `/` | Public | Landing page. The team list loads from the API. |
| `/login` | Students, technologists, lecturers | Matric number, first name and password. |
| `/Group-12-admin` | Lecturer and administrators | Not linked in the main navigation (small "Staff sign in" link in the footer). |
| `/Adeshina` | Super Admin only | Not linked anywhere. Protect it with backend authorisation. |
| `/app/...` | Signed-in members | Student and technologist dashboards. |

## Demo accounts (demo mode only)

| Role | Page | Matric or ID | First name | Password |
|---|---|---|---|---|
| Super Admin | `/Adeshina` | 20240204114 | none | `Adeshina#2026` |
| Lecturer | `/Group-12-admin` | LEC-001 | none | `Lecturer` (must be changed at first login) |
| Technologist | `/login` | TECH-001 | Technologist | `Tech@12345` |
| Student | `/login` | 20240214099 | Emmanuel | `Student@123` |

The sign in pages have buttons that fill these in. The demo passwords and the reset button live only in demo mode. **Remove `js/mock-backend.js` for production.**

## What you can try in the demo

1. **Student**: Equipment, Check and book, pick a date, pick slots, submit. Track it under My bookings. Report a fault.
2. **Technologist**: Booking requests, Approve (with self-service) or Reject (with a reason), Record collection, Return and inspect, mark damaged. A fault opens, a penalty applies.
3. **Double booking**: try to book an overlapping slot on the same equipment. It is refused.
4. **Lecturer**: sign in, change the password, register a student, create an administrator with chosen permissions. The student appears on the landing page team list at once.
5. **Super Admin**: Members, Administrators, Contributors (add, confirm payment with a receipt reference), Audit log, Settings.
6. **Recovery**: on the member sign in page, "I forgot my password".

To start over, open the browser console and run `G12_MOCK._reset(); location.reload()`.

## Files

```
index.html              entry page
config.js               API address and demo switch (public, no secrets)
css/styles.css          design system, light and dark themes, responsive layout
js/mock-backend.js      DEMO backend: the full API contract, rules and seed data
js/api.js               the only place that calls the backend
js/ui.js                shared components: icons, forms, modals, tables, charts
js/public.js            landing page, sign in, password change, recovery
js/portal.js            dashboard shell, overview, equipment, booking, bookings
js/portal-admin.js      faults, reports, members, administrators, contributors, audit, settings, account
js/app.js               routing and session
render.yaml, _redirects Render deployment and SPA routing
BACKEND_HANDOFF.md      what the backend must do
tests/test-backend.js   77 checks of the rules (run with: node tests/test-backend.js)
```

## Deploy the frontend on Render

1. Put this folder in a GitHub repository.
2. In Render: **New, Static Site**, pick the repo. Build command: leave empty. Publish directory: `.`.
3. Under Redirects/Rewrites add: source `/*`, destination `/index.html`, action **Rewrite**. (A Blueprint using `render.yaml` does this for you.)
4. Open the site. It works in demo mode straight away.

To connect the real backend, follow `BACKEND_HANDOFF.md`: build the API, set `API_BASE_URL` and `USE_MOCK: false` in `config.js`, redeploy.

## Things to know before the presentation

- Demo data lives in the browser. Each person who opens the site sees their own copy. The real backend is what makes data shared and permanent.
- The first-login password rule for Dr. Omilabu (`Lecturer`) is built in. The real backend must also enforce it.
- No secrets are in this code. The Super Admin demo password is for demo mode only. In production, set it from a Render environment variable.
