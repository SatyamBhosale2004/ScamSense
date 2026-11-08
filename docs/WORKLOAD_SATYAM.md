# ScamSense — Satyam's Workload, Code Walkthrough & Defense Guide

---

## 1. Files to be Coded and Committed by Satyam

Below is the complete inventory of files assigned to my workload (~55-60% of the project). I am responsible for coding, testing, and committing these files:

### Database & Seed Setup
- `db/schema.sql` (Database initialization, `users` table, `scan_history` table, default admin bcrypt seed)

### Backend Server (`server/src/`)
- **Server Startup & Express Setup:**
  - `server/src/server.ts` (HTTP server listener)
  - `server/src/app.ts` (Express configuration, CORS, JSON body limit, routing, error handler)
  - `server/src/config/env.ts` (Zod environment variable schema & validation)
  - `server/src/config/db.ts` (mysql2/promise connection pool)
- **Security Middleware:**
  - `server/src/middleware/authMiddleware.ts` (`authenticate`, `optionalAuthenticate`, `authorize`)
- **Authentication & User Management:**
  - `server/src/controllers/authController.ts` (`register`, `login`, `logout`, `getMe`)
  - `server/src/routes/authRoutes.ts` (Auth endpoint URL mapping)
- **Threat Intelligence & Scanner:**
  - `server/src/utils/regexAnalyzer.ts` (5 heuristic scam patterns + OTP safety exception)
  - `server/src/utils/googleSafeBrowsing.ts` (Google Safe Browsing API v5 client + Protocol Buffer binary parser)
  - `server/src/controllers/scanController.ts` (`analyzeMessage`, `getUserScans`, `getAllScansAdmin`, `getScanById`, `deleteScan`)
  - `server/src/routes/scanRoutes.ts` (Scanner and scan history endpoint URL mapping)
- **Notification Services:**
  - `server/src/utils/emailService.ts` (Nodemailer SMTP welcome email dispatcher)
- **Automated Verification:**
  - `server/test-phase4.ps1` (Automated scan engine verification script)

### Frontend Client (`client/src/`)
- **Application Core & Global State:**
  - `client/src/main.tsx` (React DOM bootstrap)
  - `client/src/App.tsx` (Route definitions & root theme provider)
  - `client/src/theme.ts` (Material UI dark theme tokens & component styles)
  - `client/src/context/AuthContext.tsx` (`AuthProvider`, `useAuth`, session refresh, login, register, logout)
- **Shared Layout Components:**
  - `client/src/components/layout/Navbar.tsx` (Navigation bar with role-based links & mobile drawer)
  - `client/src/components/layout/Footer.tsx` (Footer with 2-column balanced links)
- **Assigned Feature Pages:**
  - `client/src/pages/HomePage.tsx` (Hero landing page with CTAs)
  - `client/src/pages/LoginPage.tsx` (Tabbed Sign In and Registration form)
  - `client/src/pages/ScanPage.tsx` (Real-time message analyzer & personal scan history table)
  - `client/src/pages/admin/AdminDashboard.tsx` (Core dashboard shell + Platform Scans audit tab)

---

## 2. In-Depth Line-by-Line & Function-by-Function Code Breakdown

---

### A. Configuration & Server Core

#### 1. `server/src/config/env.ts`
- **Purpose:** Ensures the server never starts with missing environment variables.
- **Line-by-line explanation:**
  - Lines 10–25 (`envSchema`): Uses Zod to define constraints on `PORT` (string coerced to number), `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `JWT_SECRET` (min 10 characters), and `CLIENT_URL` (default `http://localhost:5173`).
  - Lines 27–45: Adds optional keys for `GOOGLE_SAFE_BROWSING_API_KEY`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `EMAIL_FROM`.
  - Lines 48–60: Calls `envSchema.safeParse(process.env)`. If validation fails, it loops through `error.issues`, prints what is missing, and calls `process.exit(1)` immediately. If valid, exports the strongly-typed `env` object.

#### 2. `server/src/config/db.ts`
- **Purpose:** Creates a reusable MySQL connection pool.
- **Line-by-line explanation:**
  - Lines 10–25: Imports `mysql` from `mysql2/promise`.
  - Calls `mysql.createPool({...})` passing `host`, `user`, `password`, `database`, `port` from `env`, plus `waitForConnections: true`, `connectionLimit: 10`, and `queueLimit: 0`.
  - Exported as default `pool`. Allows asynchronous queries via `pool.execute(sql, params)`.

#### 3. `server/src/app.ts`
- **Purpose:** Configures Express application middleware, routes, and error handling.
- **Line-by-line explanation:**
  - Lines 18–35: Mounts `cors({ origin: env.CLIENT_URL, credentials: true })` so React on port 5173 can send cookies to Express on port 5000.
  - Line 38: Mounts `express.json({ limit: "20kb" })` preventing memory exhaustion DoS attacks.
  - Line 40: Mounts `cookieParser()` to read `req.cookies`.
  - Lines 45–60: Mounts routers: `/api/auth` (authRoutes), `/api/scans` and `/api/analyze` (scanRoutes), `/api/quizzes` (quizRoutes), `/api/articles` (articleRoutes), `/api/contact` (contactRoutes).
  - Line 65: Health check route `GET /api/health` returning `{ success: true, timestamp }`.
  - Lines 70–85: 404 handler for unknown URLs and 500 global error-handling middleware.

#### 4. `server/src/server.ts`
- **Purpose:** Starts the Node HTTP server.
- **Line-by-line explanation:**
  - Imports `app` from `./app.js` and `env` from `./config/env.js`.
  - Calls `app.listen(env.PORT, () => { console.log(...) })` to listen on port 5000.

---

### B. Security Middleware (`server/src/middleware/authMiddleware.ts`)

- **`authenticate(req, res, next)`**:
  - Step 1: Reads `const token = req.cookies?.token;`.
  - Step 2: If no token exists, returns `401 Unauthorized` with `"Not authenticated"`.
  - Step 3: Calls `jwt.verify(token, env.JWT_SECRET) as JwtPayload`.
  - Step 4: Attaches `{ id, email, role }` to `req.user` and calls `next()`. If token is expired or altered, catches error and returns `401 Unauthorized`.
- **`optionalAuthenticate(req, res, next)`**:
  - Step 1: Checks `req.cookies?.token`. If absent, leaves `req.user = undefined` and immediately calls `next()`.
  - Step 2: If present, verifies JWT. If valid, attaches `req.user`. If invalid, leaves `req.user = undefined` and still calls `next()`.
  - Why? Allows guest users to analyze messages and take quizzes, and allows `GET /api/auth/me` to return `data: null` with HTTP 200 rather than polluting the browser console with red 401 errors.
- **`authorize(...roles)`**:
  - Step 1: Checks if `req.user` exists. If not, returns 401.
  - Step 2: Checks `roles.includes(req.user.role)`. If `req.user.role === 'admin'`, calls `next()`. If not, returns `403 Forbidden` with `"Access denied. You don't have permission."`.

---

### C. Authentication Module (`server/src/controllers/authController.ts`)

- **`register(req, res)`**:
  - Step 1: Validates `req.body` using `registerSchema` (name 2–50 chars, valid email, password min 6 chars).
  - Step 2: Queries `SELECT id FROM users WHERE email = ?`. If found, returns `409 Conflict` (`"An account with this email already exists"`).
  - Step 3: Hashes password via `await bcrypt.hash(password, 10)` (10 salt rounds).
  - Step 4: Executes `INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'user')`.
  - Step 5: Calls `sendWelcomeEmail(email, name)` in background (wrapped in try/catch so email failure never blocks successful registration).
  - Step 6: Returns `201 Created` with new user ID, name, email, and role.
- **`login(req, res)`**:
  - Step 1: Validates `loginSchema` (email and password).
  - Step 2: Queries `SELECT * FROM users WHERE email = ?`. If no row found, returns `401 Unauthorized` (`"Invalid email or password"`).
  - Step 3: Executes `await bcrypt.compare(password, user.password_hash)`. If false, returns `401 Unauthorized`.
  - Step 4: Generates JWT via `jwt.sign({ id: user.id, email: user.email, role: user.role }, env.JWT_SECRET, { expiresIn: "24h" })`.
  - Step 5: Sets cookie: `res.cookie("token", token, { httpOnly: true, sameSite: "lax", maxAge: 24 * 60 * 60 * 1000 })`.
  - Step 6: Returns `200 OK` with user profile.
- **`logout(req, res)`**:
  - Clears session cookie via `res.clearCookie("token", { httpOnly: true, sameSite: "lax" })` and returns `200 OK`.
- **`getMe(req, res)`**:
  - If `!req.user` (guest), returns `200 OK` with `{ success: true, data: null }`.
  - If `req.user` is present, queries `SELECT id, name, email, role, created_at FROM users WHERE id = ?` and returns fresh user record.

---

### D. Threat Analysis Engine

#### 1. `server/src/utils/regexAnalyzer.ts`
- **`analyzeTextRegex(text: string)`**:
  - Initializes `findings: RegexFinding[] = []`.
  - Checks **False-Positive Exception first**:
    `/(never|do not|don't)\s+share\s+(your\s+)?otp/i.test(text)`
    If someone pastes legitimate bank alert advice, this flag prevents false alarms.
  - Pattern 1 (Urgent Threats): Tests against account block or service suspension threats.
  - Pattern 2 (Credential / OTP Request): Tests for demands to reveal OTP, CVV, or PIN.
  - Pattern 3 (Lottery / Prize): Tests for claims of winning cash prizes, lucky draws, or crores.
  - Pattern 4 (Suspicious URLs): Checks for raw IP addresses or link shorteners.
  - Pattern 5 (Upfront Fee / Job Scam): Checks for high-paying daily tasks requiring registration deposits.
  - Returns `{ isSuspicious: findings.length > 0, findings, isSafetyWarning }`.

#### 2. `server/src/utils/googleSafeBrowsing.ts`
- **`extractUrls(text: string)`**: Uses standard URL regex to extract all `http://` and `https://` web addresses from the message.
- **`readVarint(buffer, offset)`**:
  - Reads Protobuf variable-length integer.
  - Loops up to 10 bytes (max 64-bit varint).
  - Extracts 7 bits: `value |= (byte & 0x7f) << shift; shift += 7;`.
  - If MSB continuation bit `(byte & 0x80) === 0`, stops and returns `{ value, bytesRead }`.
  - Rejects oversized varints (>10 bytes) or unexpected buffer truncation.
- **`decodeSearchUrisResponse(buffer)`**:
  - Loops through binary buffer matching tag headers: `wireType = tag & 0x07`, `fieldNumber = tag >> 3`.
  - Wire type 2 represents length-delimited nested messages (`threatUri`).
  - Reads field 1 (`threatTypes` enum):
    - `1` $\rightarrow$ `MALWARE`
    - `2` $\rightarrow$ `SOCIAL_ENGINEERING`
    - `3` $\rightarrow$ `UNWANTED_SOFTWARE`
    - Other $\rightarrow$ preserved as `UNKNOWN_THREAT_TYPE_${val}`.
- **`checkUrlsSafeBrowsing(urls)`**:
  - Caps URLs to `MAX_URLS_TO_CHECK = 10`.
  - Sends POST/GET to Google Safe Browsing API v5 (`urls.search`).
  - Uses `AbortSignal.timeout(5000)` to prevent hanging requests.
  - If Google confirms threats, flags `hasUnsafeUrl = true`. If network fails, preserves confirmed threats and marks failed URLs with `isThreat: null` without mislabeling clean.

#### 3. `server/src/controllers/scanController.ts`
- **`analyzeMessage(req, res)`**:
  - Step 1: Validates message text length (min 3 chars).
  - Step 2: Runs `analyzeTextRegex(text)`.
  - Step 3: Extracts URLs and queries `checkUrlsSafeBrowsing(urls)`.
  - Step 4: Computes overall verdict:
    - Google threat found $\rightarrow$ `HIGH_RISK`
    - Regex pattern matched $\rightarrow$ `SUSPICIOUS`
    - URLs present but unchecked $\rightarrow$ `UNVERIFIED`
    - No red flags detected $\rightarrow$ `SAFE`
  - Step 5: If user is logged in (`req.user`), executes `INSERT INTO scan_history (user_id, message_text, verdict, threat_details) VALUES (?, ?, ?, ?)`, returning `scanId`. If guest, returns `scanId: null`.
- **`getUserScans(req, res)`**: Queries `SELECT * FROM scan_history WHERE user_id = ? ORDER BY created_at DESC`.
- **`getAllScansAdmin(req, res)`**: Admin-only query joining `users` to display all platform scans.
- **`deleteScan(req, res)`**: Verifies ownership (or admin role) and deletes scan record by ID.

#### 4. `server/src/utils/emailService.ts`
- **`sendWelcomeEmail(recipientEmail, userName)`**:
  - Checks if `env.SMTP_USER` and `env.SMTP_PASS` exist. If not configured, logs a mock simulation and returns gracefully.
  - Configures `nodemailer.createTransport({...})` with 5s greeting timeout and 10s socket timeout.
  - Sends a simple, student-friendly plain-text email: *"Welcome to ScamSense, [Name]! Your account has been successfully created."*.
  - Sanitizes error logging so credentials are never leaked if SMTP fails.

---

### E. Frontend Application Core & User Flow

#### 1. `client/src/context/AuthContext.tsx`
- **`refreshUser()`**: Calls `GET /api/auth/me` with `credentials: "include"`. Sets `user` state. If guest, sets `user: null`.
- **`login(email, password)`**: Calls `POST /api/auth/login`. On success, updates `user` state.
- **`register(name, email, password)`**: Calls `POST /api/auth/register`.
- **`logout()`**: Calls `POST /api/auth/logout` and resets `user: null`.

#### 2. `client/src/pages/HomePage.tsx`
- Implemented strictly from Excalidraw wireframe.
- Clean hero heading: *"Detect Online Scams with Confidence"*.
- Subtitle explaining heuristic pattern matching and URL analysis.
- Two action buttons: "Learn More" (navigates to `/about`) and "Check Scam" (navigates to `/scan`).

#### 3. `client/src/pages/LoginPage.tsx`
- Tab 0: Sign In form (Email, Password) with instant redirect to `/scan`.
- Tab 1: Create Account form (Name, Email, Password). Submits registration, confirms welcome email dispatch, and switches to Sign In tab.
- High-contrast Pearl White card inputs (`#000000` text).

#### 4. `client/src/pages/ScanPage.tsx`
- Accepts message text input.
- Submits to `POST /api/analyze`.
- Renders verdict chip banner (`SAFE` in Green, `SUSPICIOUS` in Amber, `HIGH_RISK` in Red, `UNVERIFIED` in Blue).
- Renders breakdown of detected regex patterns with explanations.
- For authenticated users, renders personal scan history table with date, message preview, verdict chip, and delete button.

#### 5. `client/src/pages/admin/AdminDashboard.tsx` (Core & Scans Tab)
- Shell guarded by `if (!user || user.role !== 'admin') navigate('/')`.
- Responsive horizontal scrolling `<Tabs>` (`variant="scrollable"`).
- Tab 1 (Platform Scans): Table displaying all user scans across the platform with search filter by user/message and single-click delete.

---

## 3. The Authentic Google Safe Browsing API v5 Narrative (For Viva Defense)

When your evaluator asks about your URL scanner and challenges you faced, deliver this exact response:

> *"Sir, I designed the system architecture, authentication, database connection pool, and the threat analysis engine.*  
>  
> *When integrating the Google Safe Browsing API, older tutorials and documentation referenced the legacy v4 REST endpoints, which returned standard JSON responses. However, when I migrated to the modern Google Safe Browsing API v5 (`urls.search`), Google returned a binary Protocol Buffer (`application/x-protobuf`) response.*  
>  
> *When calling `res.json()`, Node.js threw `SyntaxError: Unexpected token in JSON at position 0`. In Postman, the response looked like unreadable binary characters.*  
>  
> *After investigating the Google API documentation, I realized v5 uses Protobuf binary serialization for performance. Rather than introducing complex external Protobuf schema compilation tools (`protobufjs` / `protoc`), I researched the Protobuf wire format and built a lightweight in-memory `Buffer` parser using Node.js standard libraries.*  
>  
> *My decoder reads varints (Variable-length integers encoded in 7-bit chunks with an MSB continuation bit), matches field tags, and extracts the threat classification enum (`MALWARE`, `SOCIAL_ENGINEERING`, `UNWANTED_SOFTWARE`) cleanly and safely."*

---

## 4. Key Viva Questions & Answers for Satyam

### Q1: Why did you use httpOnly cookies instead of localStorage for JWT?
**Answer:**  
*"Tokens stored in localStorage can be stolen by any malicious JavaScript injected via a Cross-Site Scripting (XSS) attack using `localStorage.getItem('token')`. By configuring `httpOnly` cookies with `SameSite=lax`, client-side JavaScript has zero access to the cookie. The browser automatically attaches the cookie to API requests, providing strong session security."*

### Q2: How does bcrypt prevent database credential theft?
**Answer:**  
*"Bcrypt uses a one-way mathematical hashing algorithm combined with a 16-byte random salt and 10 work factor rounds. Even if two users share the same password, their hashes in MySQL are completely distinct. Furthermore, bcrypt's slow hashing cost makes dictionary and rainbow table attacks computationally infeasible."*

### Q3: How do you prevent false alarms when scanning legitimate bank alerts?
**Answer:**  
*"Legitimate bank transaction alerts frequently include the word 'OTP' along with safety advice like 'Never share your OTP with anyone'. In `regexAnalyzer.ts`, our engine checks for legitimate safety advice phrasing. If present and no malicious URLs or phishing threats are detected, the message is safely classified as SAFE."*
