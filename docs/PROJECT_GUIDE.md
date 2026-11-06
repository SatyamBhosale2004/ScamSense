# ScamSense — Project Guide

## What Is This Project?

ScamSense is a cybersecurity awareness platform. Users can:
- **Analyze suspicious messages** using regex pattern matching to detect scams
- **Take quizzes** about phishing, UPI fraud, and online safety
- **Read articles** about cybersecurity topics

Two roles: **User** (regular users) and **Admin** (manages quiz questions and articles).

---

## Folder Structure

```
ScamSense/
│
├── client/                    ← React frontend (Vite + TypeScript + Tailwind)
│   ├── src/                   ← Frontend source code
│   ├── package.json           ← Frontend dependencies
│   └── vite.config.ts         ← Vite dev server config
│
├── server/                    ← Node.js/Express backend
│   ├── src/                   ← Backend source code (explained below)
│   ├── .env                   ← YOUR environment variables (not in git!)
│   ├── .env.example           ← Template — copy to .env and fill in
│   ├── package.json           ← Backend dependencies
│   └── tsconfig.json          ← TypeScript compiler config
│
├── db/
│   └── schema.sql             ← MySQL database schema (run this first!)
│
├── docs/                      ← Documentation and guides
│   ├── PROJECT_GUIDE.md       ← This file
│   ├── LEARN_AUTH.md           ← Line-by-line code explanation
│   ├── API_CONTRACT.md        ← API endpoint specifications
│   └── DESIGN_SYSTEM.md       ← UI color palette and fonts
│
├── samples/                   ← Sample data files
│   └── labelled_messages.json ← Sample scam/safe messages for testing
│
├── .gitignore                 ← Files git should ignore
└── README.md                  ← Project overview
```

### Server Source Code Structure

```
server/src/
│
├── config/                    ← Configuration files
│   ├── env.ts                 ← Validates .env using Zod — ensures all required
│   │                             environment variables exist before server starts
│   └── db.ts                  ← Creates MySQL connection pool — all DB queries
│                                 go through this pool
│
├── controllers/               ← Business logic — "what happens when a request arrives"
│   └── authController.ts      ← Handles register, login, logout, getMe
│                                 (future: quizController.ts, articleController.ts, etc.)
│
├── middleware/                ← Functions that run BEFORE controllers
│   └── authMiddleware.ts      ← authenticate: checks JWT token
│                                 authorize: checks user role (RBAC)
│
├── routes/                    ← URL → Controller mapping
│   └── authRoutes.ts          ← Maps /register, /login, /logout, /me to controllers
│                                 (future: quizRoutes.ts, articleRoutes.ts, etc.)
│
├── app.ts                     ← Creates the Express app, mounts middleware and routes
└── server.ts                  ← Starts the HTTP server on a port
```

### Why This Structure?

| Concept | File | Why Separate? |
|---------|------|---------------|
| Config | `config/` | Keep all settings in one place — easy to change |
| Routes | `routes/` | URL mapping is separate from logic — easy to see all endpoints |
| Controllers | `controllers/` | Business logic is isolated — easy to test and modify |
| Middleware | `middleware/` | Reusable checks (auth, roles) — used across multiple routes |
| App setup | `app.ts` | Configures Express — separate from starting the server |
| Server start | `server.ts` | Just starts listening — clean separation |

---

## How to Set Up and Run

### Prerequisites

1. **Node.js** (v18 or higher) — [nodejs.org](https://nodejs.org)
2. **MySQL** (v8 or higher) — [dev.mysql.com/downloads](https://dev.mysql.com/downloads/mysql/)

### Step 1: Set Up the Database

Open MySQL terminal or MySQL Workbench and run:

```sql
-- Run the schema file
source d:/Thinkpad/satyam_d/cdac/wpt/project/ScamSense/db/schema.sql;
```

Or copy-paste the contents of `db/schema.sql` into MySQL Workbench.

This creates:
- Database `scamsense_db`
- Table `users` with columns: id, name, email, password, role, created_at, updated_at
- A default admin account (email: `admin@scamsense.com`, password: `Admin@123`)

### Step 2: Configure Environment Variables

```bash
cd server

# Copy the example env file
copy .env.example .env    # Windows
# cp .env.example .env    # Linux/Mac
```

Edit `.env` and set your MySQL password:

```env
DB_PASSWORD=your_mysql_password_here
JWT_SECRET=scamsense-super-secret-key-change-in-production-2024
```

### Step 3: Install Dependencies and Run

```bash
# Install backend packages
cd server
npm install

# Start the development server (with auto-reload)
npm run dev
```

You should see:
```
ScamSense API running at http://localhost:5000
```

### Step 4: Run the Frontend (separate terminal)

```bash
cd client
npm install
npm run dev
```

Frontend runs at `http://localhost:5173`

---

## How to Test the Auth API

Use **Postman**, **Thunder Client** (VS Code extension), or **curl** in terminal.

### Test 1: Health Check

```
GET http://localhost:5000/api/health
```

Expected response:
```json
{ "success": true, "message": "ScamSense API is running" }
```

### Test 2: Register a User

```
POST http://localhost:5000/api/auth/register
Content-Type: application/json

{
  "name": "Satyam",
  "email": "satyam@example.com",
  "password": "Test@123"
}
```

Expected: `201` — `"Account created successfully. Please log in."`

### Test 3: Login

```
POST http://localhost:5000/api/auth/login
Content-Type: application/json

{
  "email": "satyam@example.com",
  "password": "Test@123"
}
```

Expected: `200` — Returns user data + sets a `token` cookie.

> **In Postman**: After login, check the "Cookies" tab — you'll see a `token` cookie. Postman auto-sends it on subsequent requests.

### Test 4: Get Current User (Protected Route)

```
GET http://localhost:5000/api/auth/me
```

Expected: `200` — Returns your user data (the cookie is sent automatically).

If not logged in: `401` — `"Not logged in. Please login first."`

### Test 5: Logout

```
POST http://localhost:5000/api/auth/logout
```

Expected: `200` — `"Logged out successfully"` + cookie is cleared.

### Test 6: Login as Admin

```
POST http://localhost:5000/api/auth/login
Content-Type: application/json

{
  "email": "admin@scamsense.com",
  "password": "Admin@123"
}
```

Expected: `200` — data shows `"role": "admin"`

### Test 7: Validation Errors

```
POST http://localhost:5000/api/auth/register
Content-Type: application/json

{
  "name": "A",
  "email": "not-an-email",
  "password": "weak"
}
```

Expected: `400` — Shows validation error like `"Name must be at least 2 characters"`

---

## Git Workflow (Working in Branches)

Since this is a team repo with branches:

### First Time Setup

```bash
# Clone the repo (your teammate already did this)
git clone <repo-url>
cd ScamSense

# See all branches
git branch -a

# Switch to your branch
git checkout your-branch-name
# OR create a new branch from main
git checkout -b satyam/auth
```

### Daily Workflow

```bash
# 1. Check which branch you're on
git branch

# 2. Check what files changed
git status

# 3. Add your changes
git add .

# 4. Commit with a clear message
git commit -m "feat: add auth system - register, login, logout, getMe"

# 5. Push to your branch
git push origin your-branch-name
```

### Branch Naming Convention

```
satyam/auth           ← auth feature
satyam/quiz-crud      ← quiz CRUD
satyam/contact-us     ← contact us feature
```

### Merging to Main

```bash
# 1. Switch to main
git checkout main

# 2. Pull latest changes
git pull origin main

# 3. Merge your branch
git merge satyam/auth

# 4. Push the merged main
git push origin main
```

### Important Git Rules

- **Never commit `.env`** — it has secrets (it's in `.gitignore`)
- **Never commit `node_modules/`** — too large (it's in `.gitignore`)
- **Always pull before pushing** — `git pull origin your-branch` to avoid conflicts

---

## Build Phases

| Phase | What to Build | Status |
|-------|---------------|--------|
| 1. AUTH | Register, Login, Logout, JWT, RBAC | ✅ Done |
| 2. Content Manager | Admin CRUD for Quiz questions + Articles | ⬜ Next |
| 3. Contact Us | Contact form submission + admin view | ⬜ Pending |
| 4. Analyze Regex | Message analysis with regex patterns | ⬜ Pending |
| 5. Frontend Static | Home page, About Us page | ⬜ Pending |
| 6. Frontend Dynamic | Login, Register, Quiz, Analyze pages | ⬜ Pending |

---

## API Endpoints Summary

### Auth (Phase 1 — Done ✅)

| Method | Endpoint | Auth? | Description |
|--------|----------|-------|-------------|
| POST | `/api/auth/register` | No | Create user account |
| POST | `/api/auth/login` | No | Login + get JWT cookie |
| POST | `/api/auth/logout` | No | Clear JWT cookie |
| GET | `/api/auth/me` | Yes | Get current user data |

### Quiz (Phase 2 — Planned)

| Method | Endpoint | Auth? | Role | Description |
|--------|----------|-------|------|-------------|
| GET | `/api/admin/question` | Yes | admin, user | List questions |
| POST | `/api/admin/question` | Yes | admin | Create question |
| PATCH | `/api/admin/question/:id` | Yes | admin | Update question |
| DELETE | `/api/admin/question/:id` | Yes | admin | Delete question |
| GET | `/api/admin/answer` | Yes | admin, user | List answers/options |
| POST | `/api/user/answer` | Yes | user | Submit quiz answers |
| GET | `/api/user/result` | Yes | user | Get quiz results |

### Articles (Phase 2 — Planned)

| Method | Endpoint | Auth? | Role | Description |
|--------|----------|-------|------|-------------|
| GET | `/api/admin/article` | Yes | admin, user | List articles |
| POST | `/api/admin/article` | Yes | admin | Create article |
| PATCH | `/api/admin/article/:id` | Yes | admin | Update article |
| DELETE | `/api/admin/article/:id` | Yes | admin | Delete article |

### Contact (Phase 3 — Planned)

| Method | Endpoint | Auth? | Description |
|--------|----------|-------|-------------|
| POST | `/api/user/contactUs` | No | Submit contact form |
| GET | `/api/admin/contact` | Yes (admin) | View all messages |

### Analyze (Phase 4 — Planned)

| Method | Endpoint | Auth? | Description |
|--------|----------|-------|-------------|
| POST | `/api/user/message` | Yes | Analyze a message |
| GET | `/api/user/message` | Yes | Get scan history (paginated) |
| GET | `/api/user/riskLevel` | Yes | Get risk level for a scan |

---

## What to Say in Presentation

### Architecture
> "We use a 3-tier architecture: React frontend, Express.js API server, and MySQL database. The frontend makes HTTP requests to the backend, and the backend queries the database."

### Auth System
> "We implemented JWT-based authentication. On login, the server creates a signed JWT token and stores it in an httpOnly cookie. On every protected request, our authenticate middleware reads the cookie, verifies the JWT, and attaches the user data to the request. For authorization, we have an authorize middleware that checks the user's role."

### Security
> "We hash passwords with bcrypt before storing them — never plain text. JWTs are stored in httpOnly cookies so JavaScript can't steal them (prevents XSS). We use parameterized queries to prevent SQL injection. We validate all input with Zod. Error messages don't reveal whether the email or password was wrong (prevents enumeration attacks)."

### Database
> "We designed a normalized database. The users table has an ENUM column for roles which restricts values to 'user' or 'admin'. Passwords are stored as bcrypt hashes (VARCHAR 255). We use timestamps for auditing."

