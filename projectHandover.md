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
│   │   │   ├── emailService.ts      # SMTP welcome email delivery (Nodemailer, fault-tolerant)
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
- **SMTP Welcome Email Notification:** Sends a welcome email upon registration with platform introduction; fault-tolerant with server-side error logging to prevent registration failure or duplicate account retries; zero emails on login/logout.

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

### Phase 5: Frontend Development (Static Pages & Contact Us — Aligned to Excalidraw Wireframes)
- **Theme & Design Tokens:** `theme.ts` configured using official design system (`#000000` Black, `#E7FE55` Electric Lime, `#F8D4FE` Lavender Pink, `#F2F4FE` Pearl White, `Geist Sans` & `Geist Mono` fonts). Clean, standard Material UI styling without artificial glows or gradients.
- **Navbar ([`Navbar.tsx`](file:///d:/Thinkpad/satyam_d/cdac/wpt/project/ScamSense-Reference/client/src/components/layout/Navbar.tsx)):** Exactly matches the wireframe (`ScamSense` on left; `Home`, `About`, `Contact`, `Scan`, `Quiz`, `Articles`, and `[Login/Register]` outline button on right, with responsive mobile Drawer).
- **Footer ([`Footer.tsx`](file:///d:/Thinkpad/satyam_d/cdac/wpt/project/ScamSense-Reference/client/src/components/layout/Footer.tsx)):** Clean student-crafted layout. Prominent `ScamSense` title on left, two spacious and balanced columns on right (`Home, About, Contact` and `Scan, Quiz`). Corporate "All rights reserved" boilerplate completely removed.
- **Home Page ([`HomePage.tsx`](file:///d:/Thinkpad/satyam_d/cdac/wpt/project/ScamSense-Reference/client/src/pages/HomePage.tsx)):** Direct translation of the Home wireframe. Single clean hero section with heading and subtitle on the left, and two stacked CTA buttons on the right (`Learn More` and `Check Scam`). No extra marketing or filler sections.
- **About Us Page ([`AboutPage.tsx`](file:///d:/Thinkpad/satyam_d/cdac/wpt/project/ScamSense-Reference/client/src/pages/AboutPage.tsx)):** Direct translation of the About wireframe. Centered `About Us` title, `Our Goal` section (label on left, goal text on right), centered `How ScamSense Helps` title, and 3 horizontal Pearl White cards (`Message & URL Analysis`, `Quizzes`, `Articles`) connected by flow arrows.
- **Contact Us Page ([`ContactPage.tsx`](file:///d:/Thinkpad/satyam_d/cdac/wpt/project/ScamSense-Reference/client/src/pages/ContactPage.tsx)):** Direct translation of the Contact wireframe. Centered `Contact Us` heading, `Any Queries? Fill this form` subtitle, centered Pearl White card with input fields (`name`, `email`, `subject`, `message`), and submit button. Fully connected to `POST /api/contact` and saves directly into MySQL table `contact_messages`. Input text contrast fixed with `lightInputStyles` for high readability.
- **Scan Page ([`ScanPage.tsx`](file:///d:/Thinkpad/satyam_d/cdac/wpt/project/ScamSense-Reference/client/src/pages/ScanPage.tsx)):** Direct translation of the Scan wireframe. Centered `Validate Your Message` title, `Check here if msg is a scam or not?` subtitle. Dual-column main card: left side has message textarea (`Enter Msg`) and `Analyze` button; right side has `MSG report` with Verdict box, findings/reputation breakdown (`WHY verdict / BODY`), and `DISCLAIMER` box. Includes `SCAN HISTORY` section displaying past scans for logged-in users and friendly callout for guests. Fully integrated with `POST /api/analyze` and `GET /api/scans` (persists to MySQL `scans` table with cookie credentials).
- **Authentication Context ([`AuthContext.tsx`](file:///d:/Thinkpad/satyam_d/cdac/wpt/project/ScamSense-Reference/client/src/context/AuthContext.tsx)):** Global auth provider managing user login, register, logout, and automatic session restoration via `GET /api/auth/me`. Transmits `httpOnly` JWT cookies across Vite proxy with `{ credentials: "include" }`.
- **Login & Register Page ([`LoginPage.tsx`](file:///d:/Thinkpad/satyam_d/cdac/wpt/project/ScamSense-Reference/client/src/pages/LoginPage.tsx)):** Clean, beginner-friendly UI styled like the Contact form in Pearl White (`#F2F4FE`). Includes high-contrast black text inputs, tabbed toggle between "Sign In" and "Create Account", pre-seeded Admin hint (`admin@scamsense.com`), and automatic redirect upon login.
- **Quiz Platform ([`QuizzesPage.tsx`](file:///d:/Thinkpad/satyam_d/cdac/wpt/project/ScamSense-Reference/client/src/pages/QuizzesPage.tsx)):** Direct translation of the Quiz wireframe. Displays available quizzes as cards (`GET /api/quizzes`), opening questions inline on the same page. Includes `QUIZ _ NAME` and `SCORE:` header, questions with selectable options, `NEXT` question button, `SUBMIT` with server grading & feedback, and `RETAKE` button. Connected to `POST /api/quizzes/:id/attempts` (supports guest testing and saves to `quiz_attempts` for authenticated users).
- **Admin Control Panel ([`AdminDashboard.tsx`](file:///d:/Thinkpad/satyam_d/cdac/wpt/project/ScamSense-Reference/client/src/pages/admin/AdminDashboard.tsx)):** Dedicated management dashboard for users with `role === 'admin'`. Displays inquiry metric cards (Total, Pending, Resolved), status filter tabs (`all`, `new`, `read`, `resolved`), keyword search, and direct status updates (`PATCH /api/contact/:id/status`) and deletion (`DELETE /api/contact/:id`).
- **Simplified Welcome Email ([`emailService.ts`](file:///d:/Thinkpad/satyam_d/cdac/wpt/project/ScamSense-Reference/server/src/utils/emailService.ts)):** Pure plain-text message only (no HTML, tables, or complex mail templates), fault-tolerant, duplicate-proof.
- **Build & Compilation:** Verified with `tsc -b && vite build` (passes in 851ms with 0 errors). Backend verified with `tsc --noEmit` (0 errors).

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
| **Phase 4** | **Scam Analyzer (Regex & Google API)** | 5 Regex patterns + Google Safe Browsing v5 + Scan history | ✅ **COMPLETED** |
| **Phase 5** | **Frontend Static & Core Pages** | Responsive Navbar, Footer, Home Page, About Us Page | ✅ **COMPLETED** |
| **Phase 6** | **Frontend Dynamic & Protected Pages** | Auth Context, Login/Register, Scanner UI, Inline Quiz UI, Articles UI, Admin Dashboard with Scans, Inquiries & CRUD | ✅ **COMPLETED** |

---

## 8. Summary of Completed Frontend & Dynamic Integration

1. **Authentication (`/login`):**
   - Clean, student-style tabs for Sign In and Create Account.
   - Removed admin demo credentials box from public view.
   - SMTP notification on successful user registration.
2. **Contact Us (`/contact`):**
   - High-contrast inputs (`#000000` text) with instant submit to MySQL `contact_messages`.
   - `status` column dropped from MySQL and backend, allowing simplified direct message display and deletion.
3. **Scam Scanner (`/scan`):**
   - Real-time text analysis combining 5 regex rules and Google Safe Browsing API v5 reputation checks.
   - Authenticated scan history table with single-click delete.
4. **Quiz Engine (`/quizzes`):**
   - Inline question player allowing students to answer questions, proceed through steps, submit for server-evaluated score, view educational explanations, and retake quizzes without leaving the page.
5. **Articles Knowledge Base (`/articles`):**
   - Matches Excalidraw wireframe with centered `ARTICLES` heading, 2-column Pearl White (`#F2F4FE`) cards, scrollable formatted body (`maxHeight: 360px`, `overflowY: auto`), and a `MORE` button.
6. **Admin Dashboard (`/admin`):**
   - Protected strictly for `role: "admin"`.
   - 4-tab control panel:
     - **Contact Inquiries:** Displays submissions directly with keyword search and delete.
     - **Platform Scans:** Lists all platform scam reports (`GET /api/scans/all`) with verdict chips and delete.
     - **Quizzes Manager:** Full CRUD (list, create quiz dialog, add question dialog with correct-option radio, delete quiz).
     - **Articles Manager:** Full CRUD (list, create article dialog, edit article dialog, delete article).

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
