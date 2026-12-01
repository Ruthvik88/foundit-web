# CampusClaim (FoundIt)

> A lost & found board for college campuses — report lost items, find what you're looking for, and reunite belongings with their owners.

![Stack](https://img.shields.io/badge/Stack-Node.js%20%2B%20Express%20%2B%20PostgreSQL-6366f1)
![License](https://img.shields.io/badge/License-MIT-green)

## Features

- **Report lost or found items** with photos, categories, and verification questions
- **Search & filter** by keyword, category, and item type
- **Verification flow** — claimers must answer a secret question set by the reporter
- **Private contact details** — shared with the other party after a claim is verified
- **Claim activity** — arrange a handoff and confirm when an item was returned
- **Suggested matches** — recent found reports ranked by title, category, and location
- **Email notifications** when an item is claimed
- **Image uploads** via Cloudinary
- **JWT authentication** with bcrypt password hashing
- **Auto-expiry** — items expire after 30 days

---

## Project Structure

```
campusclaim/
├── backend/
│   ├── server.js           # Express entry point
│   ├── db.js               # PostgreSQL Pool
│   ├── middleware/
│   │   └── auth.js         # JWT verification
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

- **Node.js** 18+
- **PostgreSQL** 14+ running locally
- (Optional) Cloudinary account for image uploads
- (Optional) Gmail App Password or SendGrid key for email notifications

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

For an existing database, apply the campus pilot migration before starting the updated server:

```bash
psql -d campusclaim -v ON_ERROR_STOP=1 -f migrations/001-campus-pilot.sql
```

### 3. Configure Environment

```bash
cp .env.example .env
# Edit .env with your DATABASE_URL and JWT_SECRET
```

At minimum, set:
| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | ✅ | PostgreSQL connection string |
| `JWT_SECRET` | ✅ | Random string for signing tokens |
| `PORT` | | Server port (default: 3000) |
| `CLIENT_URL` | | Frontend origin for CORS |
| `CLOUDINARY_CLOUD_NAME` | | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | | Cloudinary API secret |
| `EMAIL_USER` | | Gmail address |
| `EMAIL_PASS` | | Gmail App Password |
| `SENDGRID_API_KEY` | | SendGrid API key (overrides Gmail) |

### 4. Start the Backend

```bash
npm start
# or for dev with auto-reload:
npm run dev
```

Server runs at `http://localhost:3000`.

### 5. Serve the Frontend

Open `http://localhost:3000/` to use the frontend served by Express. For separate frontend development, serve `frontend/` with VS Code Live Server on port 5500.

> **Tip:** The backend CORS config allows `localhost:5500` and `127.0.0.1:5500` by default.

### 6. Grant moderation access

Register the staff member's account through FoundIt, then grant that account access using a database administrator connection:

```sql
UPDATE users SET is_admin = TRUE WHERE email = 'moderator@example.edu';
```

The moderator can then sign in at `admin.html` or `/admin` on Vercel. To revoke access, set `is_admin` to `FALSE`. Remove the old `ADMIN_KEY` from your deployment configuration. Rotate any real Cloudinary or email credentials previously committed to the repository.

To use the existing API smoke script against a local test instance, set `SMOKE_ADMIN_EMAIL` and `SMOKE_ADMIN_PASSWORD` for a test moderator account, then run `npm run test:api` from `backend`. The script creates and deletes test listings.

---

## API Reference

### Auth

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | `/api/auth/register` | No | Create account → `{ token, user }` |
| POST | `/api/auth/login` | No | Sign in → `{ token, user }` |
| GET | `/api/auth/me` | JWT | Get current user |

### Items

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/api/items` | No | List items (query: `type`, `category`, `q`, `status`) |
| GET | `/api/items/stats` | No | Active reports and confirmed returns |
| GET | `/api/items/:id` | No | Get single item |
| POST | `/api/items` | JWT | Create item (multipart/form-data with optional `image`) |
| GET | `/api/items/:id/suggestions` | Reporter | Recent found reports similar to the user's lost report |
| PATCH | `/api/items/:id/claim` | JWT | Verify answer, claim item, and get reporter contact details |
| PATCH | `/api/items/:id/return` | Reporter | Confirm the handoff |
| PATCH | `/api/items/:id/expire` | Admin | Close an active report |
| DELETE | `/api/items/:id` | Admin | Remove a report |

### Matches

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/api/matches/my` | JWT | Items claimed by current user |
| GET | `/api/matches/incoming` | JWT | Verified claims on the current user's reports |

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

In Supabase, open the intended active project and choose **Connect → Session pooler**. Use that project's connection string and database password for `DATABASE_URL` in Render's Environment settings. Keep the host, port, and project-specific username together as displayed. URL-encode reserved characters in the password. Set `JWT_SECRET` and any Cloudinary or email variables in Render, and let Render provide `PORT`.

For a fresh database apply `backend/schema.sql`. For an existing FoundIt database that predates the campus-pilot schema, apply `backend/migrations/001-campus-pilot.sql` to preserve existing data.

The Render URL serves the board at `/`, moderation at `/admin`, and the API at `/api`. For a custom frontend or custom domain, set `CLIENT_URL` to its HTTPS origin. Verify `/api/health` and `/api/items?limit=1` after deploy. The second endpoint confirms that the app can query the listings table.

### Backend → Railway

1. Push the `backend/` folder to a GitHub repo
2. Create a new project on [Railway](https://railway.app)
3. Add a **PostgreSQL** plugin
4. Connect your GitHub repo
5. Set environment variables in the Railway dashboard:
   - `DATABASE_URL` — provided automatically by the Postgres plugin
   - `JWT_SECRET` — generate a random string
   - `CLIENT_URL` — your Vercel frontend URL
   - Cloudinary & email vars as needed
6. Railway will auto-detect `railway.json` and deploy

### Frontend → Vercel

1. Push the `frontend/` folder to a GitHub repo (or the same repo)
2. Import on [Vercel](https://vercel.com)
3. Set the root directory to `frontend/`
4. Set `configuredApiBase` in `api-config.js` to your public Railway backend URL (HTTPS). Both frontend pages use it.
5. Deploy. The frontend serves the listings at `/` and moderation at `/admin`.

---

## License

MIT
