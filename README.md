# CampusClaim (FoundIt)

> A lost & found board for college campuses — report lost items, find what you're looking for, and reunite belongings with their owners.

![Stack](https://img.shields.io/badge/Stack-Node.js%20%2B%20Express%20%2B%20PostgreSQL-6366f1)
![License](https://img.shields.io/badge/License-MIT-green)

## Features

- **Report lost or found items** with photos and categories. Found reports use a private verification answer.
- **Search & filter** by keyword, category, and item type
- **Ownership claims and finder responses** — reporters review verified claims on found items and finder notes on lost items.
- **Private contact details** — shared with the other party during an approved handoff.
- **Handoff activity** — approve, decline or withdraw responses, reopen a canceled handoff, or confirm the return. Moderators can dismiss responses from the review queue.
- **Suggested matches** — found reports ranked by title, category, campus location text, and the dates of the loss and find.
- **Optional email notifications** when a new response arrives.
- **Image uploads** via Cloudinary
- **Guest and account sign-in** with revocable sessions and bcrypt password hashing for accounts
- **Shareable listing links** and a **My Activity** page for reports and claims
- **Auto-expiry** — items expire after 30 days

---

## Project Structure

```
campusclaim/
├── backend/
│   ├── server.js           # Express entry point
│   ├── db.js               # PostgreSQL Pool
│   ├── middleware/
│   │   └── auth.js         # Account and guest sessions
│   ├── routes/
│   │   ├── auth.js         # /api/auth/*
│   │   ├── items.js        # /api/items/*
│   │   └── matches.js      # /api/matches/*
│   ├── services/
│   │   ├── cloudinary.js   # Image upload helper
│   │   └── email.js        # Email notifications
│   ├── schema.sql          # CREATE TABLE statements
│   ├── seed.sql            # 6 sample items
│   ├── .env.example        # Environment template
│   ├── railway.json        # Railway deploy config
│   └── package.json
└── frontend/
    ├── index.html
    ├── style.css
    ├── app.js
    ├── api-config.js      # Shared frontend API URL
    └── vercel.json         # Vercel admin route
```

---

## Local Setup

### Prerequisites

- **Node.js** 24 LTS
- **PostgreSQL** 14+ running locally
- (Optional) Cloudinary account for image uploads
- Optional SMTP, Gmail, or SendGrid for claim notifications

### 1. Clone & Install

```bash
cd campusclaim/backend
npm install
```

### 2. Create the Database

```bash
createdb campusclaim
psql -d campusclaim -f schema.sql
psql -d campusclaim -f seed.sql
```

For an existing database, apply any pending migrations in order using the backend database role:

```bash
psql -d campusclaim -v ON_ERROR_STOP=1 -f migrations/001-campus-pilot.sql
psql -d campusclaim -v ON_ERROR_STOP=1 -f migrations/002-phase-one.sql
psql -d campusclaim -v ON_ERROR_STOP=1 -f migrations/003-guest-access.sql
psql -d campusclaim -v ON_ERROR_STOP=1 -f migrations/004-report-management.sql
psql -d campusclaim -v ON_ERROR_STOP=1 -f migrations/005-claim-review.sql
```

### 3. Configure Environment

```bash
cp .env.example .env
# Edit .env with your DATABASE_URL and any optional integrations
```

At minimum, set:
| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | ✅ | PostgreSQL connection string |
| `DATABASE_CA_CERT` | | Trusted database CA in PEM format if the remote certificate uses a private CA |
| `PORT` | | Server port (default: 3000) |
| `CLIENT_URL` | | Frontend origin for CORS |
| `CLOUDINARY_CLOUD_NAME` | | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | | Cloudinary API secret |
| `EMAIL_USER` | | Gmail address and email sender |
| `EMAIL_PASS` | | Gmail App Password |
| `SENDGRID_API_KEY` | | SendGrid API key (overrides Gmail) |
| `SMTP_URL` | | SMTP URL (overrides SendGrid and Gmail) |

Public browsing works without an account. Choose **Continue as guest** to post or claim without an email address or password. Guest access lasts up to eight hours in that browser tab. Use an account if you need to return later to manage reports. For optional claim notifications, account holders can choose **Verify email for notifications** in their profile. Gmail uses `EMAIL_USER` and `EMAIL_PASS`.

### 4. Start the Backend

```bash
npm start
# or for dev with auto-reload:
npm run dev
```

Server runs at `http://localhost:3000`.

### 5. Serve the Frontend

Open the hosted frontend for the deployed API. To use a local frontend against a local API, temporarily point the `API_BASE` constants in `frontend/app.js` and `frontend/admin.html` to `http://localhost:3000`, then serve the pages from Express or Live Server on port 5500. Keep the Render URL in the deployable source.

> **Tip:** The backend CORS config allows `localhost:5500` and `127.0.0.1:5500` by default.

### 6. Grant moderation access

Register the staff member's account through FoundIt, then grant that account access using a database administrator connection:

```sql
UPDATE users SET is_admin = TRUE WHERE email = 'moderator@example.edu';
```

The moderator can then sign in at `admin.html` or `/admin` on Vercel. To revoke access, set `is_admin` to `FALSE`. Remove the old `ADMIN_KEY` from your deployment configuration. Rotate any real Cloudinary or email credentials previously committed to the repository.

To run the API smoke script against a disposable local database, set `SMOKE_ADMIN_EMAIL` and `SMOKE_ADMIN_PASSWORD` to a test moderator account. Run `npm run test:api` from `backend`. The script creates and deletes test listings. Set `SMOKE_CLOUDINARY=true` only when using a test Cloudinary account for an actual upload.

---

## API Reference

### Auth

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | `/api/auth/register` | No | Create account → `{ token, user }` |
| POST | `/api/auth/login` | No | Sign in → `{ token, user }` |
| POST | `/api/auth/guest` | No | Start a guest session → `{ token, user }` |
| GET | `/api/auth/me` | Session | Get current user and verification status |
| POST | `/api/auth/logout` | Session | Revoke the current session |
| POST | `/api/auth/verification/send` | Account session | Send an optional email verification code |
| POST | `/api/auth/verification/confirm` | Account session | Enable email notifications by confirming a code |

### Items

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/api/items` | No | List items (query: `type`, `category`, `q`, `status`) |
| GET | `/api/items/stats` | No | Active reports and confirmed returns |
| GET | `/api/items/:id` | No | Get single item |
| GET | `/api/items/mine` | Session | List reports you posted (query: `limit`, `offset`) |
| GET | `/api/items/:id/manage` | Reporter | Load report fields for editing, including the reporter’s private contact |
| POST | `/api/items` | Account or guest session | Create item (multipart/form-data with optional `image`) |
| PATCH | `/api/items/:id` | Reporter | Edit an unclaimed report (multipart/form-data) |
| PATCH | `/api/items/:id/close` | Reporter | Close an unclaimed report |
| PATCH | `/api/items/:id/renew` | Reporter | Reopen or extend an unclaimed report for 30 days |
| GET | `/api/items/:id/suggestions` | Reporter | Rank active found reports for the lost report and explain the ranking |
| PATCH | `/api/items/:id/claim` | Account or guest session | Verify the answer and request ownership review |
| PATCH | `/api/items/:id/respond` | Account or guest session | Send a finder note and contact method for a lost report |
| PATCH | `/api/items/:id/return` | Reporter | Confirm a completed handoff using its `match_id` |
| PATCH | `/api/items/:id/expire` | Admin | Close an active report |
| DELETE | `/api/items/:id` | Admin | Remove a report |

### Matches

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/api/matches/my` | Session | Responses sent by the current user |
| GET | `/api/matches/incoming` | Session | Responses on the current user's reports |
| PATCH | `/api/matches/:id/approve` | Reporter | Approve a pending response and start a handoff |
| PATCH | `/api/matches/:id/decline` | Reporter | Decline a pending response or cancel an approved handoff |
| PATCH | `/api/matches/:id/withdraw` | Responder | Withdraw a response or cancel an approved handoff |
| GET | `/api/matches/queue` | Admin | Open responses and handoffs without private contact details (query `offset`) |
| PATCH | `/api/matches/:id/dismiss` | Admin | Dismiss a response or reopen a report with an approved handoff |

### Health

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Server status check |

---

## Deployment

### Render web service with Supabase PostgreSQL

Use the repository root so the Render service has access to both `backend/` and `frontend/`.

| Render setting | Value |
|---|---|
| Root Directory | Leave blank (repository root) |
| Build Command | `npm --prefix backend ci` |
| Start Command | `npm --prefix backend start` |
| Health Check Path | `/api/health` |

In Supabase, open the intended active project and choose **Connect → Session pooler**. Set the connection string and database password as `DATABASE_URL` on Render. Keep the host, port, and username together as displayed, and URL-encode reserved characters in the password. Remote PostgreSQL connections require certificate validation. Set `DATABASE_CA_CERT` if the host uses a private CA. Use the database owner or a backend role with matching table access and RLS privileges. Let Render provide `PORT`.

For a fresh database apply `backend/schema.sql`. For an existing deployment, back up the database and apply any pending migrations in order. Migration 002 replaces the plaintext answer column with hashes and needs a short posting and claiming maintenance window. Earlier backend builds expect that column, and existing JWT sessions require users to sign in again after that cutover. Migration 003 enables guest identities. Apply `004-report-management.sql` before deploying Phase 2 so owners can close and renew reports.

For Phase 3, use a short maintenance window for claims and activity. Apply `005-claim-review.sql` in Supabase before merging the deployment branch. It preserves existing handoffs and renames the old claims table so earlier API builds cannot expose pending response contact details. Once Render is **Live** and Vercel production is **Ready**, refresh any open FoundIt tabs and verify a finder response and a found-item claim. Backend rollbacks require the matching database schema.

Use `CLIENT_URL=https://foundit-web-murex.vercel.app` for the current split deployment. Sign-in, reporting, and claiming work independently of email settings. Keep the existing `EMAIL_USER` and `EMAIL_PASS` settings for optional Gmail delivery on a host that supports outbound Gmail SMTP. Rotate any still-active secrets that appeared in Git history. Verify read-only endpoints first, then start a guest session and submit a test report.

The frontend serves the board at `/`, listing links at `/items/<id>`, My Activity at `/activity`, and moderation at `/admin`. Render serves the API at `/api`. For a custom frontend or custom domain, set `CLIENT_URL` to its HTTPS origin. Verify `/api/health` and `/api/items?limit=1` after deploy, then open a copied listing URL and test an owner action from My Activity.

### Backend → Railway

1. Push the `backend/` folder to a GitHub repo
2. Create a new project on [Railway](https://railway.app)
3. Add a **PostgreSQL** plugin
4. Connect your GitHub repo
5. Set environment variables in the Railway dashboard:
   - `DATABASE_URL` — provided automatically by the Postgres plugin
   - `CLIENT_URL` — your Vercel frontend URL
   - Cloudinary & email vars as needed
6. Railway will auto-detect `railway.json` and deploy

### Frontend → Vercel

1. Push the `frontend/` folder to a GitHub repo (or the same repo)
2. Import on [Vercel](https://vercel.com)
3. Set the root directory to `frontend/`
4. The `API_BASE` constants in `app.js` and `admin.html` target the public Render backend. Update both if you migrate to a different backend URL.
5. Deploy. The frontend serves the listings at `/` and moderation at `/admin`.

---

## License

MIT
