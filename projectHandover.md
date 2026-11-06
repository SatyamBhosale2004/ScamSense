# ScamSense — Project Handover & Context Document

> **Notice for the Developer / AI Assistant:**
> This document provides the complete context, current state, architectural decisions, completed work, and detailed instructions for continuing development on **ScamSense**. Please read this before starting work. Do NOT refactor or undo existing code without reason; follow the beginner-friendly style and phased approach outlined here.

---

## 1. Project Background & Student Context

- **Student:** Satyam (First-time developer, beginner level).
- **Course / Context:** CDAC ACTS Pune — PGCP-AC Web Programming Technologies (WPT) Mini Project.
- **Goal:** The codebase must be clean, secure, and production-ready, yet **easy to understand and reproduce from blank** by a student. Avoid over-engineering (no complex abstraction layers, clean simple controller-to-DB pattern). Every code file must maintain **detailed educational comments explaining what each non-trivial line does and why**.
- **Submission Problem Statement:**
  > *ScamSense is a cybersecurity awareness platform designed to help users identify potential online scams and understand digital security threats. Users can analyze suspicious messages using regex pattern matching (detecting OTP requests, suspicious links, lottery fraud), take cybersecurity quizzes, and read educational articles on phishing, UPI fraud, and online safety. Built using ReactJS, Node.js, Express.js, and MySQL.*

---

## 2. Mandatory CDAC Project Requirements Checklist

| Requirement | CDAC Specification | ScamSense Implementation |
|---|---|---|
| **1. Frontend** | ReactJS, Home, Login, Register, About Us, Contact Us | React 19 + TypeScript + Vite + Tailwind CSS in `client/` |
| **2. Backend** | Node.js / ExpressJS | Node.js + Express 5 (ESM) + TypeScript in `server/` |
| **3. Database** | Normalized MySQL schema, constraints, sample data | MySQL 8 schema in `db/schema.sql` with relationships & seed admin |
| **4. RBAC & Auth** | Authentication, Authorization, Session/Cookie, Validations | JWT in `httpOnly` cookie, bcrypt hashing, Zod validation, `user` and `admin` roles |
| **5. CRUD Operations** | Full CRUD for major entities | Quizzes, Questions, Articles, Contact messages, Scan history |
| **6. Presentation** | Architecture, DB design, security, demonstration | Supported by `docs/PROJECT_GUIDE.md`, `docs/LEARN_AUTH.md` & `docs/LEARN_CONTENT_MANAGER.md` |

---

## 3. Technology Stack & Environment Details

- **Operating System:** Windows
- **Node Version:** Node.js v22 LTS
- **Backend (`/server`):**
  - Node.js + Express 5.3.0
  - TypeScript (Target: `ES2022`, Module: `NodeNext`, Resolution: `NodeNext`)
  - `"type": "module"` in `package.json` (**Important:** all local TypeScript imports must use `.js` extension, e.g., `import pool from "./db.js";`)
  - Database Driver: `mysql2/promise` (connection pooling, parameterized queries)
  - Security & Auth: `bcrypt` (password hashing), `jsonwebtoken` (JWT creation/verification), `cookie-parser` (`httpOnly` cookies)
  - Validation: `zod`
  - CORS: `cors` configured for `http://localhost:5173` with `credentials: true`
  - Dev runner: `tsx watch src/server.ts`
- **Frontend (`/client`):**
  - React 19 + TypeScript + Vite + Tailwind CSS
  - React Router DOM v6
- **Database (`/db`):**
  - MySQL database named `scamsense_db`

---

## 4. Current Architecture & Folder Structure

```
ScamSense/
│
├── client/                     # React Frontend (Vite + TS + Tailwind)
│   ├── src/
│   ├── package.json
│   └── vite.config.ts
│
├── server/                     # Express Backend
│   ├── src/
│   │   ├── config/
│   │   │   ├── env.ts          # Zod validation of process.env (JWT_SECRET, DB creds)
│   │   │   └── db.ts           # MySQL connection pool (mysql2/promise)
│   │   ├── controllers/
│   │   │   ├── authController.ts    # register, login, logout, getMe
│   │   │   ├── articleController.ts # CRUD for educational articles
│   │   │   └── quizController.ts    # CRUD for quizzes, questions & attempt grading
│   │   ├── middleware/
│   │   │   └── authMiddleware.ts    # authenticate (JWT verify) & authorize (RBAC)
│   │   ├── routes/
│   │   │   ├── authRoutes.ts        # /api/auth routes
│   │   │   ├── articleRoutes.ts     # /api/articles routes
│   │   │   └── quizRoutes.ts        # /api/quizzes routes
│   │   ├── app.ts              # Express setup, middleware, CORS, error handling
│   │   └── server.ts           # HTTP server listen on PORT (5000)
│   ├── .env                    # Local environment secrets (not in git)
│   ├── .env.example            # Environment template
│   ├── package.json
│   └── tsconfig.json
│
├── db/
│   └── schema.sql              # MySQL schema & default admin, article & quiz seeds
│
├── docs/
│   ├── PROJECT_GUIDE.md        # How to run, test, git branches, presentation guide
│   ├── LEARN_AUTH.md           # Line-by-line explanation of auth code for learning
│   ├── LEARN_CONTENT_MANAGER.md # Line-by-line explanation of articles & quiz engine
│   ├── API_CONTRACT.md         # API route specifications
│   └── DESIGN_SYSTEM.md        # UI colors and design tokens
│
├── samples/
│   └── labelled_messages.json  # Dataset for regex scam analyzer testing
│
├── projectHandover.md          # THIS FILE
└── .gitignore
```

---

## 5. Completed Work

### Phase 1: AUTH (100% Done)
- MySQL `users` table with bcrypt hash and roles (`user`, `admin`).
- Pre-seeded default admin account (`admin@scamsense.com` / `Admin@123`).
- JWT authentication in `httpOnly`, `sameSite: "lax"` cookies.
- Role-Based Access Control (RBAC) middleware (`authenticate`, `authorize`).
- Zod schema validation for all endpoints.

### Phase 2: Content Manager — Articles & Quiz Engine (100% Done)
- MySQL tables added with `ON DELETE CASCADE` foreign keys:
  - `articles`: Articles with title, content, category, author link.
  - `quizzes`: Quiz topics with description and category.
  - `questions`: Quiz questions with educational explanations.
  - `question_options`: Multiple choice choices with `is_correct` flags.
  - `quiz_attempts`: Tracks user quiz scores, totals, percentages, and timestamps.
- Realistic seed data for articles (Phishing, UPI, Social Engineering) and quizzes.
- **Article CRUD Controller & Routes:**
  - `GET /api/articles` (Public, with category and keyword search).
  - `GET /api/articles/:id` (Public).
  - `POST /api/articles` (Admin only).
  - `PUT /api/articles/:id` (Admin only).
  - `DELETE /api/articles/:id` (Admin only).
- **Quiz Controller & Routes with Anti-Cheat Architecture:**
  - `GET /api/quizzes` (Public, includes question counts).
  - `GET /api/quizzes/:id` (Public/User: `is_correct` and `explanation` strictly hidden to prevent cheating).
  - `GET /api/quizzes/:id/admin` (Admin only: includes correct answers for editing).
  - `POST /api/quizzes/:id/attempts` (Protected: server grades answers, stores record in `quiz_attempts`, returns score and explanations).
  - `GET /api/quizzes/attempts/my` (Protected: user history).
  - Admin CRUD: create/update/delete quiz, add/update/delete questions and choices.
- Verification: `npx tsc --noEmit` runs with **0 errors**.
- Learning Guide: `docs/LEARN_CONTENT_MANAGER.md` created with line-by-line breakdowns and CDAC viva defense Q&A.

---

## 6. Current API Endpoints

| Method | Endpoint | Protection | Allowed Roles | Description |
|---|---|---|---|---|
| `GET` | `/api/health` | Public | All | Server health check |
| **Auth** | | | | |
| `POST` | `/api/auth/register` | Public | Guest | Register new regular user (`role: 'user'`) |
| `POST` | `/api/auth/login` | Public | Guest / All | Login & receive `httpOnly` JWT cookie |
| `POST` | `/api/auth/logout` | Public | Logged-in | Clear session cookie |
| `GET` | `/api/auth/me` | Protected | `user`, `admin` | Fetch authenticated user profile |
| **Articles** | | | | |
| `GET` | `/api/articles` | Public | All | List articles (supports `?category=` & `?search=`) |
| `GET` | `/api/articles/:id` | Public | All | Read single article |
| `POST` | `/api/articles` | Protected | `admin` | Create article |
| `PUT` | `/api/articles/:id` | Protected | `admin` | Update article |
| `DELETE` | `/api/articles/:id` | Protected | `admin` | Delete article |
| **Quizzes** | | | | |
| `GET` | `/api/quizzes` | Public | All | List all quizzes with question count |
| `GET` | `/api/quizzes/:id` | Public | All | Get quiz questions (anti-cheat: answers hidden) |
| `POST` | `/api/quizzes/:id/attempts` | Protected | `user`, `admin` | Submit answers & get server-graded score |
| `GET` | `/api/quizzes/attempts/my` | Protected | `user`, `admin` | View personal past quiz attempts |
| `GET` | `/api/quizzes/:id/admin` | Protected | `admin` | Get quiz questions with `is_correct` for editing |
| `POST` | `/api/quizzes` | Protected | `admin` | Create new quiz |
| `PUT` | `/api/quizzes/:id` | Protected | `admin` | Update quiz title, description, category |
| `DELETE` | `/api/quizzes/:id` | Protected | `admin` | Delete quiz (cascade deletes questions/options) |
| `POST` | `/api/quizzes/:id/questions` | Protected | `admin` | Add question with choices to a quiz |
| `PUT` | `/api/quizzes/questions/:qid` | Protected | `admin` | Update question and choices |
| `DELETE` | `/api/quizzes/questions/:qid` | Protected | `admin` | Delete question |

---

## 7. Phased Roadmap

| Phase | Module | Scope | Status |
|---|---|---|---|
| **Phase 1** | **AUTH** | DB users table, JWT, httpOnly cookies, RBAC, register/login/logout/me | ✅ **COMPLETED** |
| **Phase 2** | **Content Manager (Admin CRUD)** | Quiz questions & options CRUD + Articles CRUD (Admin manages, users view/take) | ✅ **COMPLETED** |
| **Phase 3** | **Contact Us** | Public/User contact message submission + Admin review/reply status | ⏳ **NEXT TO BUILD** |
| **Phase 4** | **Scam Analyzer (Regex)** | Regex pattern detector for OTPs, lottery, fake URLs + Risk score calculator + Scan history | ⬜ Pending |
| **Phase 5** | **Frontend Static & Core Pages** | Responsive Navbar, Footer, Home Page, About Us Page | ⬜ Pending |
| **Phase 6** | **Frontend Dynamic & Protected Pages** | Auth Context, Login/Register pages, Quiz UI, Scanner UI, Admin Management Dashboard | ⬜ Pending |

---

## 8. Detailed Instructions for Next Step: Phase 3 (Contact Us Module)

When starting Phase 3 in the next chat, execute the following:

### A. Database Additions for Phase 3
Update `db/schema.sql` to add:
1. `contact_messages`:
   - `id` (INT AUTO_INCREMENT PRIMARY KEY)
   - `name` (VARCHAR(50) NOT NULL)
   - `email` (VARCHAR(100) NOT NULL)
   - `subject` (VARCHAR(150) NOT NULL)
   - `message` (TEXT NOT NULL)
   - `status` (ENUM('new', 'read', 'resolved') NOT NULL DEFAULT 'new')
   - `created_at` (TIMESTAMP DEFAULT CURRENT_TIMESTAMP)

### B. Planned Backend Files for Phase 3
- `server/src/controllers/contactController.ts` (submit message, get all messages for admin, update message status)
- `server/src/routes/contactRoutes.ts` (`POST /api/contact`, `GET /api/contact`, `PATCH /api/contact/:id/status`)
- Update `server/src/app.ts` to mount `/api/contact`
- Create `docs/LEARN_CONTACT.md`

### C. Coding Guidelines to Keep
1. **Comment every single functional line** explaining what it does.
2. Maintain ESM imports with `.js` extensions.
3. Use Zod schemas for all request validations.
4. Use parameterized SQL queries (`?`).
5. Ensure `tsc --noEmit` runs with 0 errors.

---

## 9. Quick Commands Reference

```bash
# Backend directory
cd server

# Install dependencies (already completed)
npm install

# Start backend development server (with hot reload)
npm run dev

# Run TypeScript compilation check
npm run typecheck

# Frontend directory
cd ../client
npm install
npm run dev
```
