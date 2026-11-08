# ScamSense — Complete Codebase Overview & System Architecture
# ScamSense — Complete Codebase Overview & System Architecture

This document provides a concise, high-level technical reference of every core file in the ScamSense project. It is structured to help you understand the architecture, user flows, internal workings, and function responsibilities for project presentation and viva defense.

---

## 1. System Design & Core Architecture

ScamSense is built on a decoupled 3-tier architecture:
- **Presentation Layer (Client):** Single Page Application (SPA) built with React 19, TypeScript, Vite, Tailwind CSS v4, and Material UI v7.
- **Application Layer (Server):** RESTful API built with Node.js v22 and Express 5 (ESM). Employs JSON Web Tokens (JWT) stored in `httpOnly` cookies for stateful sessions, bcrypt for one-way password hashing, Zod for request body validation, and Nodemailer for SMTP email notifications.
- **Data Layer (Database):** Normalized relational MySQL 8 schema with InnoDB engine, enforcing referential integrity and cascading deletes (`ON DELETE CASCADE`).

```
┌────────────────────────────────────────────────────────────────────────┐
│                        SCAMSENSE ARCHITECTURE                          │
└────────────────────────────────────────────────────────────────────────┘

    [ Browser / Client ]  (Port 5173 - React + Vite + Tailwind + MUI)
             │
             │ HTTP REST (JSON) + Credentials (httpOnly JWT Cookie)
             ▼
    [ Express API Server ] (Port 5000 - Node.js + TypeScript)
      ├── Security: httpOnly Cookie + JWT + Zod + bcrypt
      ├── Threat Engine: Regex Heuristics + Google Safe Browsing v5 (Protobuf)
      └── Notification: Nodemailer SMTP
             │
             │ Parameterized Queries via mysql2/promise Connection Pool
             ▼
    [ MySQL Database ]   (Port 3306 - Database: scamsense_db)
      ├── users             ├── articles
      ├── quizzes           ├── contact_messages
      ├── questions         └── scan_history
      ├── question_options
      └── quiz_attempts
```

---

## 2. Server Files (`server/src/`)

### A. Server Core & Configuration

#### 1. `server/src/server.ts`
- **Purpose:** Application entry point.
- **Internal Working:** Imports the configured Express app from `app.ts` and environment settings from `config/env.ts`. Calls `app.listen(PORT)` to start the HTTP server.

#### 2. `server/src/app.ts`
- **Purpose:** Configures Express application, global middleware, and route mounting.
- **Internal Working:**
  - Configures `cors` to accept requests from `CLIENT_URL` (default `http://localhost:5173`) with `credentials: true`.
  - Mounts `express.json({ limit: "20kb" })` to parse JSON request bodies while protecting against payload-flooding DoS attacks.
  - Mounts `cookie-parser` to parse incoming HTTP cookies.
  - Mounts all API routers under `/api/*`.
  - Defines health check (`GET /api/health`) and global 404 / 500 error handlers.

#### 3. `server/src/config/env.ts`
- **Purpose:** Environment variable validation.
- **Internal Working:** Uses Zod to parse `process.env` on server startup (`PORT`, `DB_*`, `JWT_SECRET`, `CLIENT_URL`, `GOOGLE_SAFE_BROWSING_API_KEY`, `SMTP_*`). If any required variable is missing or invalid, it throws an error immediately before the server starts.

#### 4. `server/src/config/db.ts`
- **Purpose:** MySQL connection pooling.
- **Internal Working:** Creates a reusable connection pool using `mysql2/promise` (`pool = mysql.createPool(...)`). Using a pool allows multiple HTTP requests to reuse open database connections rather than creating and destroying a connection per query.

---

### B. Middleware

#### 5. `server/src/middleware/authMiddleware.ts`
- **Purpose:** Protects routes and verifies user permissions.
- **Functions:**
  - `authenticate(req, res, next)`: Reads the `token` cookie. Verifies the signature using `jwt.verify(token, JWT_SECRET)`. If valid, attaches `{ id, email, role }` to `req.user` and calls `next()`. If missing or invalid, returns `401 Unauthorized`.
  - `optionalAuthenticate(req, res, next)`: Reads the `token` cookie if present. If valid, attaches `req.user`. If absent or expired, leaves `req.user` undefined and calls `next()` without blocking. Enables hybrid endpoints (e.g. Guest scans and `/api/auth/me`).
  - `authorize(...allowedRoles)`: Higher-order middleware factory. Checks if `req.user.role` matches one of the allowed roles (e.g. `"admin"`). Returns `403 Forbidden` if unauthorized.

---

### C. Controllers

#### 6. `server/src/controllers/authController.ts`
- **Purpose:** Handles user registration, login, logout, and profile retrieval.
- **Functions:**
  - `register(req, res)`: Validates `name`, `email`, `password` with Zod. Checks if email already exists in `users` table. Hashes password with `bcrypt.hash(password, 10)`. Inserts new user with role `'user'`. Asynchronously triggers `sendWelcomeEmail` via SMTP (wrapped in try/catch so email failure never blocks registration).
  - `login(req, res)`: Validates credentials. Fetches user by email. Compares password via `bcrypt.compare(password, user.password_hash)`. Creates JWT containing `{ id, email, role }` valid for 24 hours. Sets `httpOnly`, `sameSite: "lax"` cookie named `token`.
  - `logout(req, res)`: Clears the `token` cookie by setting `maxAge: 0`.
  - `getMe(req, res)`: If `req.user` is present, fetches fresh user details (`id`, `name`, `email`, `role`, `created_at`) from MySQL and returns 200. If `req.user` is undefined (guest), returns 200 with `data: null` to avoid red console errors in the browser.

#### 7. `server/src/controllers/scanController.ts`
- **Purpose:** Analyzes suspicious messages and manages scan history.
- **Functions:**
  - `analyzeMessage(req, res)`: Validates text length (min 3 chars). Runs `analyzeTextRegex(text)` for heuristic scam pattern matches and extracts URLs. If URLs exist, runs `checkUrlsSafeBrowsing(urls)`. Determines overall verdict (`HIGH_RISK`, `SUSPICIOUS`, `UNVERIFIED`, `SAFE`). If the user is logged in (`req.user`), automatically records the scan into `scan_history` table and returns `scanId`. If guest, returns report with `scanId: null`.
  - `getUserScans(req, res)`: Fetches past scans for the currently logged-in user (`WHERE user_id = ? ORDER BY created_at DESC`).
  - `getAllScansAdmin(req, res)`: Admin-only endpoint. Fetches all platform scans with user names and emails (`JOIN users ON users.id = scan_history.user_id`).
  - `getScanById(req, res)`: Fetches a single scan record by ID, verifying ownership or admin status.
  - `deleteScan(req, res)`: Deletes a scan record from `scan_history` after verifying ownership or admin role.

#### 8. `server/src/controllers/quizController.ts`
- **Purpose:** Manages quizzes, question banks, server-side grading, and anti-cheat protection.
- **Functions:**
  - `getAllQuizzes(req, res)`: Public list of quizzes with topic metadata and question counts.
  - `getQuizById(req, res)`: **Anti-cheat player endpoint.** Returns questions and choices with `is_correct` and `explanation` explicitly omitted from the query.
  - `getQuizByIdAdmin(req, res)`: Admin endpoint. Returns full quiz data including `is_correct` flags for editing.
  - `createQuiz(req, res)`: Admin endpoint. Validates title, category, description and inserts into `quizzes`.
  - `updateQuiz(req, res)`: Admin endpoint. Updates quiz metadata.
  - `deleteQuiz(req, res)`: Admin endpoint. Deletes quiz. Foreign key `ON DELETE CASCADE` automatically cleans up associated questions, choices, and attempts in MySQL.
  - `addQuestionToQuiz(req, res)`: Admin endpoint. Validates that **exactly one option** has `is_correct: true`. Uses a MySQL transaction (`beginTransaction`, `commit`, `rollback`) to insert the question and all child options atomically.
  - `updateQuestion(req, res)`: Admin endpoint. Uses a transaction to update question text/explanation, replace options, and commit.
  - `deleteQuestion(req, res)`: Admin endpoint. Removes a specific question and its options.
  - `submitQuizAttempt(req, res)`: **Server-Side Grading.** Validates user answers. Reads correct answers from MySQL. Computes score, percentage, and detailed feedback per question with explanations. If logged in, records the attempt into `quiz_attempts`.
  - `getUserQuizAttempts(req, res)`: Returns past quiz scores and timestamps for the logged-in user.

#### 9. `server/src/controllers/articleController.ts`
- **Purpose:** Handles educational articles and search/filter.
- **Functions:**
  - `getAllArticles(req, res)`: Public endpoint. Returns articles with optional category filter (`?category=...`) and search keyword (`?search=...`).
  - `getArticleById(req, res)`: Returns full article content by ID.
  - `createArticle(req, res)`: Admin endpoint. Validates title, category, content, and inserts into `articles`.
  - `updateArticle(req, res)`: Admin endpoint. Updates article record by ID.
  - `deleteArticle(req, res)`: Admin endpoint. Removes article by ID.

#### 10. `server/src/controllers/contactController.ts`
- **Purpose:** Handles public contact queries and admin review.
- **Functions:**
  - `submitContactMessage(req, res)`: Public endpoint. Validates sender name, email, subject, message (max 2000 chars) and stores in `contact_messages`.
  - `getAllContactMessages(req, res)`: Admin endpoint. Retrieves all contact inquiries ordered by `created_at DESC` with optional search filter (`?search=...`).
  - `getContactMessageById(req, res)`: Admin endpoint. Returns full details of a single message.
  - `deleteContactMessage(req, res)`: Admin endpoint. Deletes a message by ID.

---

### D. Routes

- `server/src/routes/authRoutes.ts`: Maps `/api/auth/register`, `/login`, `/logout`, `/me`.
- `server/src/routes/scanRoutes.ts`: Maps `/api/analyze`, `/api/scans`, `/api/scans/all`, `/api/scans/:id`.
- `server/src/routes/quizRoutes.ts`: Maps `/api/quizzes`, `/api/quizzes/:id`, `/api/quizzes/:id/attempts`, `/api/quizzes/attempts/my`, and admin CRUD.
- `server/src/routes/articleRoutes.ts`: Maps `/api/articles`, `/api/articles/:id`.
- `server/src/routes/contactRoutes.ts`: Maps `/api/contact`, `/api/contact/:id`.

---

### E. Utilities

#### 11. `server/src/utils/regexAnalyzer.ts`
- **Purpose:** Instant offline heuristics for common scam messages.
- **Functions:**
  - `analyzeTextRegex(text)`: Tests text against 5 targeted regex patterns:
    1. *Urgent Account / Service Threat* (e.g. "account will be blocked", "electricity disconnected tonight").
    2. *Credential / OTP Request* (e.g. "share your OTP", "verify password").
    3. *Fake Lottery / Cash Prize* (e.g. "won Rs 25,00,000", "KBC lucky draw").
    4. *Suspicious Link Pattern* (e.g. IP addresses, raw HTTP links, bit.ly, ngrok).
    5. *Upfront Fee / Job Scam* (e.g. "work from home earn 5000/day pay registration fee").
  - Evaluates safety exceptions (e.g. "Never share your OTP with anyone") to prevent false alarms on legitimate bank transaction alerts.

#### 12. `server/src/utils/googleSafeBrowsing.ts`
- **Purpose:** URL threat verification using Google Safe Browsing API v5.
- **Functions:**
  - `extractUrls(text)`: Extracts all URLs from message text using regex.
  - `checkUrlsSafeBrowsing(urls)`: Queries Google's `urls:search` endpoint. Decodes binary Protocol Buffers (Protobuf) responses using an in-memory `Buffer` parser.
  - `readVarint(buffer, offset)`: Low-level varint parser. Enforces 10-byte bounds check and buffer overflow validation.
  - `decodeSearchUrisResponse(buffer)`: Maps Protobuf field numbers to threat types (`MALWARE`, `SOCIAL_ENGINEERING`, `UNWANTED_SOFTWARE`) and preserves unknown threat types without crashing.

#### 13. `server/src/utils/emailService.ts`
- **Purpose:** Sends plain-text welcome emails upon account creation.
- **Functions:**
  - `sendWelcomeEmail(recipientEmail, userName)`: Initializes a Nodemailer SMTP transporter using credentials from `.env`. Sets connection timeouts (5s greeting, 10s socket). Sends a simple, welcoming plain-text email confirming registration.

---

## 3. Client Files (`client/src/`)

### A. Core & State

#### 1. `client/src/main.tsx`
- **Purpose:** React entry point.
- **Internal Working:** Mounts the React application to the DOM element `#root` and wraps it in `React.StrictMode`.

#### 2. `client/src/App.tsx`
- **Purpose:** Root application component and routing configuration.
- **Internal Working:** Wraps the entire tree in Material UI `ThemeProvider`, `CssBaseline`, `BrowserRouter`, and custom `AuthProvider`. Renders `Navbar` at the top, `Routes` in the middle, and `Footer` at the bottom.

#### 3. `client/src/theme.ts`
- **Purpose:** Material UI theme configuration.
- **Internal Working:** Configures the color palette, typography (`Geist Sans`, `Geist Mono`), and default component overrides (Buttons, Cards, TextFields) aligned with the dark theme and Pearl White card accents.

#### 4. `client/src/context/AuthContext.tsx`
- **Purpose:** Global authentication state provider (`useAuth` hook).
- **Functions:**
  - `refreshUser()`: Calls `GET /api/auth/me` on initial render. If user is logged in, stores user state; if guest, sets `user: null`.
  - `login(email, password)`: Submits credentials to `POST /api/auth/login`. On success, updates user state.
  - `register(name, email, password)`: Submits new user data to `POST /api/auth/register`.
  - `logout()`: Calls `POST /api/auth/logout` and resets state to null.

---

### B. Layout Components

#### 5. `client/src/components/layout/Navbar.tsx`
- **Purpose:** Responsive top navigation bar.
- **Internal Working:**
  - Displays ScamSense logo linking to `/`.
  - Desktop menu with links: `Home`, `About`, `Contact`, `Scan`, `Quiz`, `Articles`.
  - If logged in as admin (`role === "admin"`), displays highlighted `Admin` button.
  - Shows greeting ("Hi, [Name]") and `Logout` button when logged in, or `Login/Register` button when guest.
  - Mobile hamburger drawer for smaller viewports.

#### 6. `client/src/components/layout/Footer.tsx`
- **Purpose:** Reusable page footer.
- **Internal Working:**
  - Left side: Prominent "ScamSense" brand heading.
  - Right side: Balanced two-column navigation:
    - Column 1: `Home`, `About`, `Contact`.
    - Column 2: `Scan`, `Quiz`, `Articles`.

---

### C. Pages

#### 7. `client/src/pages/HomePage.tsx`
- **User Flow:** Landing page for all visitors.
- **Internal Working:** Displays hero title ("Detect Online Scams with Confidence"), explanatory subtitle, and two prominent CTA buttons: "Learn More" (links to `/about`) and "Check Scam" (links to `/scan`).

#### 8. `client/src/pages/AboutPage.tsx`
- **User Flow:** Explains platform purpose.
- **Internal Working:** Displays centered "About Us" heading, "Our Goal" statement, and three horizontal Material UI Cards introducing Message Analysis, Quizzes, and Educational Articles.

#### 9. `client/src/pages/LoginPage.tsx`
- **User Flow:** User sign-in and account registration.
- **Internal Working:**
  - Tab 0 (Sign In): Email and password form calling `login()`. On success, redirects to `/scan`.
  - Tab 1 (Create Account): Name, email, password form calling `register()`. On success, shows alert confirming account creation and welcome email dispatch, then automatically switches to the Sign In tab.

#### 10. `client/src/pages/ContactPage.tsx`
- **User Flow:** Public inquiry and scam report submission.
- **Internal Working:** Controlled React form with Name, Email, Subject, Message inputs. Submits via `POST /api/contact`. Displays success confirmation message upon submission.

#### 11. `client/src/pages/ScanPage.tsx`
- **User Flow:** Interactive scam message analyzer.
- **Internal Working:**
  - Accepts raw text input from user.
  - Submits to `POST /api/analyze`.
  - Displays color-coded verdict banner (`SAFE` in Green, `SUSPICIOUS` in Amber, `HIGH_RISK` in Red, `UNVERIFIED` in Blue).
  - Lists matched regex patterns with educational explanations and Google Safe Browsing reputation check results.
  - For logged-in users, displays personal scan history table with single-click delete capability.

#### 12. `client/src/pages/QuizzesPage.tsx`
- **User Flow:** Interactive cybersecurity quizzes and scoring.
- **Internal Working:**
  - Fetches and displays available quizzes as cards.
  - Clicking a quiz opens the inline player on the same page.
  - Steps through questions one at a time with "Next" button.
  - Submits answers to `POST /api/quizzes/:id/attempts`.
  - Renders score breakdown, percentage, question-by-question feedback with explanations, and a "Retake Quiz" button.

#### 13. `client/src/pages/ArticlesPage.tsx`
- **User Flow:** Educational knowledge base.
- **Internal Working:**
  - Displays category filter buttons (`All`, `Phishing`, `UPI`, `Social Media`).
  - Renders 2-column scrollable Pearl White cards (`maxHeight: 360px`, `overflowY: auto`).
  - Clicking "MORE" loads additional articles.

#### 14. `client/src/pages/admin/AdminDashboard.tsx`
- **User Flow:** Content management for users with `role: "admin"`.
- **Internal Working:**
  - Protected by auth check; non-admins are redirected.
  - Four responsive scrollable tabs:
    1. *Contact Inquiries:* Table of visitor messages with live keyword search and delete.
    2. *Platform Scans:* Audit log of all scans performed across the platform with delete.
    3. *Quiz Management:* List of quizzes, "+ Create New Quiz" modal, "+ Question" modal with radio button for marking correct answers, and delete quiz.
    4. *Articles Management:* List of articles, "+ Create New Article" modal, "Edit Article" modal, and delete article.
  - All modals feature responsive height bounds and pinned action buttons for mobile devices.

---

## 4. Database Schema (`db/schema.sql`)

| Table Name | Purpose | Key Constraints |
|---|---|---|
| `users` | Registered user credentials and roles. | `email` UNIQUE, `role` ENUM('user', 'admin') |
| `quizzes` | Quiz topics and metadata. | `id` PRIMARY KEY, `created_at` |
| `questions` | Questions belonging to a quiz. | `quiz_id` REFERENCES `quizzes(id)` ON DELETE CASCADE |
| `question_options` | Multiple-choice options for each question. | `question_id` REFERENCES `questions(id)` ON DELETE CASCADE |
| `quiz_attempts` | Recorded quiz submissions and scores. | `quiz_id` REFERENCES `quizzes(id)` ON DELETE CASCADE, `user_id` NULLABLE (guests) |
| `articles` | Educational cybersecurity guides. | `category` VARCHAR(50), `content` TEXT |
| `contact_messages` | Inquiries submitted through Contact Us. | `created_at` TIMESTAMP |
| `scan_history` | Logged-in user scam analysis reports. | `user_id` REFERENCES `users(id)` ON DELETE CASCADE |

