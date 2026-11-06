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
| **3. Database** | Normalized MySQL schema, constraints, sample data | MySQL 8 schema in `db/schema.sql` with relationships & seed data |
| **4. RBAC & Auth** | Authentication, Authorization, Session/Cookie, Validations | JWT in `httpOnly` cookie, bcrypt hashing, Zod validation, `user` and `admin` roles |
| **5. CRUD Operations** | Full CRUD for major entities | Quizzes, Questions, Articles, Contact messages, Scan history |
| **6. Presentation** | Architecture, DB design, security, demonstration | Supported by `docs/PROJECT_GUIDE.md`, `docs/LEARN_AUTH.md`, `docs/LEARN_CONTENT_MANAGER.md`, `docs/LEARN_CONTACT.md` & `docs/LEARN_SCAM_ANALYZER.md` |

---

## 3. Technology Stack & Environment Details

- **Operating System:** Windows
- **Node Version:** Node.js v22 LTS
- **Backend (`/server`):**
  - Node.js + Express 5.3.0
  - TypeScript (Target: `ES2022`, Module: `NodeNext`, Resolution: `NodeNext`)
  - `"type": "module"` in `package.json` (**Important:** all local TypeScript imports must use `.js` extension)
  - Database Driver: `mysql2/promise` (connection pooling, parameterized queries)
  - Threat Intelligence: Google Safe Browsing API v5 (`urls.search` GET endpoint for URL reputation checking)
  - Security & Auth: `bcrypt`, `jsonwebtoken`, `cookie-parser`
  - Validation: `zod`
  - CORS: `cors` configured for `http://localhost:5173` with `credentials: true`
  - Dev runner: `tsx watch src/server.ts`
- **Frontend (`/client`):**
  - React 19 + TypeScript + Vite + Tailwind CSS v4
  - React Router DOM v6
- **Database (`/db`):**
  - MySQL database named `scamsense_db`

---

## 4. Current Architecture & Folder Structure

```
ScamSense/
│
├── client/                     # React Frontend (Vite + TS + Tailwind v4)
│   ├── src/
│   ├── package.json
│   └── vite.config.ts
│
├── server/                     # Express Backend
│   ├── src/
│   │   ├── config/
│   │   │   ├── env.ts          # Zod validation of process.env (JWT_SECRET, DB creds, Google API key)
│   │   │   └── db.ts           # MySQL connection pool (mysql2/promise)
│   │   ├── controllers/
│   │   │   ├── authController.ts    # register, login, logout, getMe
│   │   │   ├── articleController.ts # CRUD for educational articles
│   │   │   ├── quizController.ts    # CRUD for quizzes, questions & attempt grading
│   │   │   ├── contactController.ts # Submit inquiries & admin status management
│   │   │   └── scanController.ts    # Scam message analysis & personal scan history
│   │   ├── middleware/
│   │   │   └── authMiddleware.ts    # authenticate (JWT), authorize (RBAC), optionalAuthenticate
│   │   ├── utils/
│   │   │   ├── googleSafeBrowsing.ts # Google Safe Browsing v5 urls:search API & URL extractor
│   │   │   └── regexAnalyzer.ts     # 5 Simple named scam regex patterns & safety exception check
│   │   ├── routes/
│   │   │   ├── authRoutes.ts        # /api/auth routes
│   │   │   ├── articleRoutes.ts     # /api/articles routes
│   │   │   ├── quizRoutes.ts        # /api/quizzes routes
│   │   │   ├── contactRoutes.ts     # /api/contact routes
│   │   │   └── scanRoutes.ts        # /api/analyze & /api/scans routes
│   │   ├── app.ts              # Express setup, middleware, CORS, error handling
│   │   └── server.ts           # HTTP server listen on PORT (5000)
│   ├── test-phase2.ps1         # Automated test script for Phase 2
│   ├── test-phase3.ps1         # Automated test script for Phase 3
│   ├── test-phase4.ps1         # Automated test script for Phase 4
│   ├── .env                    # Local environment secrets (not in git)
│   ├── .env.example            # Environment template
│   ├── package.json
│   └── tsconfig.json
│
├── db/
│   └── schema.sql              # MySQL schema & default seeds
│
├── docs/
│   ├── PROJECT_GUIDE.md        # How to run, test, 11 Postman test cases, viva guide
│   ├── LEARN_AUTH.md           # Line-by-line explanation of auth code
│   ├── LEARN_CONTENT_MANAGER.md # Line-by-line explanation of articles & quiz engine
│   ├── LEARN_CONTACT.md        # Line-by-line explanation of contact inquiries
│   ├── LEARN_SCAM_ANALYZER.md  # Line-by-line explanation of regex patterns & Google API v5
│   ├── API_CONTRACT.md         # API route specifications
│   └── DESIGN_SYSTEM.md        # UI colors and design tokens
│
├── samples/
│   └── labelled_messages.json  # 10 realistic test messages (high-risk, suspicious, safe)
│
├── projectHandover.md          # THIS FILE
└── .gitignore
```

---

## 5. Completed Work

### Phase 1: AUTH (100% Done)
- MySQL `users` table with bcrypt hash and roles (`user`, `admin`).
- Default admin account pre-seeded (`admin@scamsense.com` / `Admin@123`).
- JWT authentication in `httpOnly`, `sameSite: "lax"` cookies.
- RBAC middleware (`authenticate`, `authorize`).

### Phase 2: Content Manager — Articles & Quiz Engine (100% Done)
- Tables: `articles`, `quizzes`, `questions`, `question_options`, `quiz_attempts`.
- Seed data for articles (Phishing, UPI, Social Engineering) and quizzes.
- Anti-Cheat Quiz Architecture (hiding `is_correct` and `explanation` prior to submission).
- Full Admin CRUD on quizzes, questions, options, and articles.

### Phase 3: Contact Us Module (100% Done)
- Table: `contact_messages` with status workflow (`new`, `read`, `resolved`).
- Public `POST /api/contact` for inquiries/fraud reporting.
- Admin review dashboard endpoints with status filter and search.

### Phase 4: Scam Analyzer (Simple Regex + Google Safe Browsing v5) (Implemented — Ready for Manual Verification)
- Table: `scans` table linking personal scan history to `users.id`.
- **5 Predefined Regex Patterns:**
  1. Credential / OTP Request (with safety exception for *"Never share your OTP"* and *"Do not share this OTP"*).
  2. Urgent Account / Service Threats (blocking, disconnection).
  3. Fake Lottery / Prize Claims (KBC, cash prize).
  4. Job Offer / Upfront Fee Scams (earning daily, registration fee).
  5. UPI QR / PIN Misconceptions (scanning QR / entering PIN to receive).
- **Google Safe Browsing v5 Integration:** Queries `urls.search` GET endpoint for URL reputation; parses actual v5 response fields (`threats`, `url`, `threatTypes`); gracefully degrades to `NOT_CONFIGURED` or `UNAVAILABLE` when offline or key is missing.
- **Categorical 4-Tier Verdict System (Numerical Score Removed):**
  - `HIGH_RISK`: Google flags a URL as a known threat.
  - `SUSPICIOUS`: One or more scam regex patterns match.
  - `UNVERIFIED`: Links present in message, but Google Safe Browsing is unconfigured or unavailable.
  - `SAFE`: No scam patterns match and no unsafe URL is reported.
- **Guest vs. User Scan History:** Guests are analyzed without saving (`scanId: null`); authenticated user scans are saved to `scans` table.
- **Documentation & Tests:** `docs/LEARN_SCAM_ANALYZER.md` created, 14 manual Postman test cases in `docs/PROJECT_GUIDE.md`, and `server/test-phase4.ps1` provided.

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
| `GET` | `/api/articles` | Public | All | List articles (`?category=` & `?search=`) |
| `GET` | `/api/articles/:id` | Public | All | Read single article |
| `POST` | `/api/articles` | Protected | `admin` | Create article |
| `PUT` | `/api/articles/:id` | Protected | `admin` | Update article |
| `DELETE` | `/api/articles/:id` | Protected | `admin` | Delete article |
| **Quizzes** | | | | |
| `GET` | `/api/quizzes` | Public | All | List all quizzes with question count |
| `GET` | `/api/quizzes/:id` | Public | All | Get quiz questions (answers hidden) |
| `POST` | `/api/quizzes/:id/attempts` | Protected | `user`, `admin` | Submit answers & get server-graded score |
| `GET` | `/api/quizzes/attempts/my` | Protected | `user`, `admin` | View personal past quiz attempts |
| `GET` | `/api/quizzes/:id/admin` | Protected | `admin` | Get quiz questions with `is_correct` for editing |
| `POST` | `/api/quizzes` | Protected | `admin` | Create new quiz |
| `PUT` | `/api/quizzes/:id` | Protected | `admin` | Update quiz title, description, category |
| `DELETE` | `/api/quizzes/:id` | Protected | `admin` | Delete quiz (cascade deletes questions/options) |
| `POST` | `/api/quizzes/:id/questions` | Protected | `admin` | Add question with choices to a quiz |
| `PUT` | `/api/quizzes/questions/:qid` | Protected | `admin` | Update question and choices |
| `DELETE` | `/api/quizzes/questions/:qid` | Protected | `admin` | Delete question |
| **Contact Us** | | | | |
| `POST` | `/api/contact` | Public | All | Submit inquiry / report scam |
| `GET` | `/api/contact` | Protected | `admin` | View inquiries (`?status=` / `?search=`) |
| `GET` | `/api/contact/:id` | Protected | `admin` | View inquiry details |
| `PATCH` | `/api/contact/:id/status` | Protected | `admin` | Update status (`new`, `read`, `resolved`) |
| `DELETE` | `/api/contact/:id` | Protected | `admin` | Delete inquiry |
| **Scam Analyzer** | | | | |
| `POST` | `/api/analyze` | Public / User | All | Analyze message with regex patterns & Google Safe Browsing |
| `GET` | `/api/scans` | Protected | `user`, `admin` | Get personal scan history |
| `GET` | `/api/scans/:id` | Protected | `user`, `admin` | Get full scan report by ID |
| `DELETE` | `/api/scans/:id` | Protected | `user`, `admin` | Delete scan from history |

---

## 7. Phased Roadmap

| Phase | Module | Scope | Status |
|---|---|---|---|
| **Phase 1** | **AUTH** | DB users table, JWT, httpOnly cookies, RBAC, register/login/logout/me | ✅ **COMPLETED** |
| **Phase 2** | **Content Manager (Admin CRUD)** | Quiz questions & options CRUD + Articles CRUD (Admin manages, users view/take) | ✅ **COMPLETED** |
| **Phase 3** | **Contact Us** | Public/User contact message submission + Admin review status | ✅ **COMPLETED** |
| **Phase 4** | **Scam Analyzer (Regex & Google API)** | 5 Regex patterns + Google Safe Browsing v5 + Scan history | 🛠️ **IMPLEMENTED (Testing in Progress)** |
| **Phase 5** | **Frontend Static & Core Pages** | Responsive Navbar, Footer, Home Page, About Us Page, Contact Us Page | ⏳ **PENDING PHASE 4 SIGN-OFF** |
| **Phase 6** | **Frontend Dynamic & Protected Pages** | Auth Context, Login/Register pages, Quiz UI, Scanner UI, Admin Management Dashboard | ⬜ Pending |

---

## 8. Detailed Instructions for Next Step: Phase 5 (Frontend Static & Core Pages)

When starting Phase 5, execute the following:

### Scope for Phase 5
1. Configure frontend styling and ensure color tokens match `docs/DESIGN_SYSTEM.md`:
   - Dark background (`bg-black` / `#000000`)
   - Accent Electric Lime (`bg-brand-lime` / `#E7FE55`)
   - Lavender Pink (`bg-brand-lavender` / `#F8D4FE`)
   - Pearl White (`text-brand-pearl` / `#F2F4FE`)
   - Fonts: `Geist Sans` and `Geist Mono`
2. Build reusable layout components:
   - `client/src/components/layout/Navbar.tsx` (Responsive header with navigation links, logo, active state, login button).
   - `client/src/components/layout/Footer.tsx` (Footer with quick links, cyber safety helplines 1930, CDAC student credits).
3. Build static public pages:
   - `client/src/pages/HomePage.tsx` (Hero banner, quick scanner CTA, feature highlights: Regex analyzer, Quiz challenges, Educational articles, scam stats).
   - `client/src/pages/AboutPage.tsx` (Problem statement, project objectives, tech stack explanation, educational purpose).
   - `client/src/pages/ContactPage.tsx` (Contact inquiry form connecting to `POST /api/contact` with loading, success & error states).
4. Configure React Router DOM in `client/src/App.tsx`.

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

# Automated tests
.\test-phase2.ps1
.\test-phase3.ps1
.\test-phase4.ps1

# Frontend directory
cd ../client
npm install
npm run dev
```
