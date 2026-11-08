# ScamSense — Satyam's Technical Implementation & Project Defense Guide

---

## 1. Module Scope & Responsibilities

As the lead developer on ScamSense, my responsibilities encompass the core system architecture, authentication system, threat analysis engine, educational content management, and end-to-end integration:

1. **System Foundation & Database:**
   - 3-tier architecture setup (React 19 + Express 5 + MySQL 8).
   - MySQL database pool configuration (`mysql2/promise`) and relational schema for `users`, `scan_history`, and `articles`.
2. **Authentication & Role-Based Access Control (RBAC):**
   - User registration with bcrypt hashing (10 salt rounds) and automatic SMTP welcome email delivery.
   - User login with JWT session tokens delivered in secure `httpOnly` cookies.
   - Custom Express security middleware: `authenticate`, `optionalAuthenticate`, and `authorize("admin")`.
3. **Frontend Core & Landing Experience:**
   - Application shell, routing (`react-router-dom`), dark theme design with high-contrast Material UI components.
   - Responsive Navigation Bar (`Navbar.tsx`) with dynamic role-based links and mobile drawer.
   - Reusable Page Footer (`Footer.tsx`) with balanced navigation columns.
   - Minimalist Home Landing Page (`HomePage.tsx`) matching Excalidraw wireframes.
   - Tabbed Authentication UI (`LoginPage.tsx`) for Sign In and Account Creation.
4. **Threat Analysis Engine (Scam Scanner):**
   - Heuristic offline regex analyzer detecting 5 scam patterns with false-positive safety exceptions.
   - Google Safe Browsing API v5 integration with custom Protocol Buffer (Protobuf) binary decoder.
   - Real-time scanner UI (`ScanPage.tsx`) with color-coded verdict banners and personal scan history table.
5. **Educational Articles Module:**
   - Full-stack CRUD for cybersecurity articles (`ArticlesPage.tsx`, `articleController.ts`, `articleRoutes.ts`).
   - Articles Management tab in Admin Control Panel (`AdminDashboard.tsx`).
6. **API Testing & Postman Verification:**
   - Comprehensive test payloads for all auth, scanning, and article endpoints.

---

## 2. Inventory of Assigned Files

### Database
- `db/schema.sql` (Tables: `users`, `scan_history`, `articles`)

### Backend Server (`server/src/`)
- **Core & Config:** `server.ts`, `app.ts`, `config/env.ts`, `config/db.ts`
- **Security & Middleware:** `middleware/authMiddleware.ts`
- **Auth Module:** `controllers/authController.ts`, `routes/authRoutes.ts`
- **Threat Engine:** `controllers/scanController.ts`, `routes/scanRoutes.ts`, `utils/regexAnalyzer.ts`, `utils/googleSafeBrowsing.ts`
- **Articles Module:** `controllers/articleController.ts`, `routes/articleRoutes.ts`
- **Notification:** `utils/emailService.ts`

### Frontend Client (`client/src/`)
- **Core & State:** `main.tsx`, `App.tsx`, `theme.ts`, `context/AuthContext.tsx`
- **Layout:** `components/layout/Navbar.tsx`, `components/layout/Footer.tsx`
- **Pages:** `pages/HomePage.tsx`, `pages/LoginPage.tsx`, `pages/ScanPage.tsx`, `pages/ArticlesPage.tsx`
- **Admin Hub:** `pages/admin/AdminDashboard.tsx` (Shell + Platform Scans Tab + Articles Tab)

---

## 3. Deep-Dive: Code Implementation & Internal Workings

### A. Authentication & Session Management
- **Password Security:** In `authController.ts`, raw user passwords are never stored in the database. When a user registers:
  ```typescript
  const passwordHash = await bcrypt.hash(password, 10);
  ```
  During login, `bcrypt.compare(password, user.password_hash)` securely verifies the plain-text input against the stored salted hash.
- **Why `httpOnly` Cookies?**
  Instead of storing JWTs in browser `localStorage` (which is vulnerable to Cross-Site Scripting / XSS theft via JavaScript), tokens are delivered in `httpOnly`, `sameSite: "lax"`, `path: "/"` cookies. The browser handles token attachment automatically on subsequent requests, and client JavaScript cannot read the token.
- **Middleware Mechanics:**
  - `authenticate`: Validates `req.cookies.token` with `jwt.verify(token, JWT_SECRET)` and attaches `{ id, email, role }` to `req.user`. Returns 401 if missing or invalid.
  - `optionalAuthenticate`: Checks for the cookie. If present, sets `req.user`. If absent, leaves `req.user` undefined and allows the request to continue. This powers `POST /api/analyze` (so both guests and logged-in users can scan messages) and `GET /api/auth/me` (returning 200 with `data: null` for guests rather than throwing red 401 errors in the browser console).
  - `authorize("admin")`: Enforces that `req.user.role === 'admin'`; unauthorized visitors receive `403 Forbidden`.

---

### B. Threat Analysis Engine (Regex + Google Safe Browsing)

#### 1. Regex Heuristics (`utils/regexAnalyzer.ts`)
The engine evaluates suspicious messages offline against 5 targeted regex patterns:
1. **Urgent Threat:** `/account.*(suspend|deactivat|block)|electricity.*disconnect|immediately.*verify/i`
2. **Credential / OTP Request:** `/(share|send|enter|verify).*(otp|one time password|pin|password|cvv)/i`
3. **Lottery / Prize Fraud:** `/(won|winner|claim).*(lottery|prize|reward|cash|\$|rs\.?|crore|lakh)/i`
4. **Suspicious URLs:** Links with IP addresses, raw HTTP protocol, or shorteners (bit.ly, ngrok, tinyurl).
5. **Fake Job / Upfront Fee:** `/(part[\s-]?time|work from home|earn\s+daily).*(deposit|registration\s+fee|telegram)/i`

**False-Positive Prevention:** Legitimate transaction messages often contain the words "OTP" and "Never share" (e.g. *"482910 is your OTP. Never share with anyone"*). The engine checks for safety advice phrasing:
```typescript
const isSafetyWarning = /(never|do not|don't)\s+share\s+(your\s+)?otp/i.test(text);
```
If present and no other red flags exist, it classifies the message as `SAFE`.

---

#### 2. The Google Safe Browsing API v5 Protocol Buffer Story (For Evaluator & Viva)

> **Important Defense Narrative for Sir / Examiner:**  
> *"When building the URL scanner, I initially looked at Google Safe Browsing API documentation. Older v4 examples used standard JSON REST endpoints. However, when migrating to Google Safe Browsing API v5 (`urls.search`), Google returned a binary Protocol Buffer (`application/x-protobuf`) response instead of JSON.*  
>  
> *When calling `res.json()`, Node.js threw `SyntaxError: Unexpected token in JSON at position 0`. In Postman, the response looked like unreadable binary characters.*  
>  
> *After investigating the Google API documentation, I realized v5 uses Protobuf binary serialization for performance. Rather than introducing complex, heavyweight external Protobuf schema compilation tools (`protobufjs` / `protoc`), I researched the Protobuf wire format and built a lightweight in-memory `Buffer` parser using Node.js standard libraries.*  
>  
> *My decoder reads varints (Variable-length integers encoded in 7-bit chunks with an MSB continuation bit), matches field tags, and extracts the threat classification enum (`MALWARE`, `SOCIAL_ENGINEERING`, `UNWANTED_SOFTWARE`) cleanly and safely."*

**Protobuf Decoder Breakdown (`utils/googleSafeBrowsing.ts`):**
```typescript
function readVarint(buffer: Buffer, offset: number): { value: number; bytesRead: number } {
  let value = 0;
  let shift = 0;
  let bytesRead = 0;

  while (offset + bytesRead < buffer.length) {
    const byte = buffer[offset + bytesRead];
    bytesRead++;
    // Extract lower 7 bits and shift into value
    value |= (byte & 0x7f) << shift;
    shift += 7;

    // If MSB (0x80) is 0, this is the last byte of the varint
    if ((byte & 0x80) === 0) {
      return { value, bytesRead };
    }

    if (bytesRead > 10) {
      throw new Error("Malformed varint: exceeds 10 bytes");
    }
  }
  throw new Error("Unexpected end of buffer while reading varint");
}
```

---

## 4. System Design Flows (For Excalidraw Reproduction)

You can easily redraw these three clean flows in Excalidraw during your demonstration:

### Flow 1: Authentication & RBAC Lifecycle

```
[ User on /login ]
       │
       │ POST /api/auth/login { email, password }
       ▼
[ authController.login() ]
       ├── 1. Zod Validation (valid email & min 6 char password)
       ├── 2. Query MySQL: SELECT * FROM users WHERE email = ?
       ├── 3. bcrypt.compare(password, user.password_hash)
       ├── 4. jwt.sign({ id, email, role }, JWT_SECRET, { expiresIn: '24h' })
       └── 5. res.cookie("token", jwt, { httpOnly: true, sameSite: "lax" })
       │
       ▼
[ Client AuthContext ]
       ├── Stores user state in memory
       ├── Redirects to /scan
       └── Displays "Admin" link in Navbar if role === "admin"
```

---

### Flow 2: Threat Analysis & Verdict Pipeline

```
[ User enters message in /scan ]
       │
       │ POST /api/analyze { text } (with optional credentials)
       ▼
[ scanController.analyzeMessage() ]
       │
       ├── Step 1: Run regexAnalyzer.ts (5 Heuristic Patterns)
       │           ├── Urgent Threat Pattern?
       │           ├── OTP / Credential Request?
       │           ├── Fake Lottery / Cash Prize?
       │           └── Upfront Fee Scam?
       │
       ├── Step 2: Extract URLs with regex
       │           └── If URLs present -> Call Google Safe Browsing v5 (Protobuf)
       │               ├── Decode binary Buffer using readVarint()
       │               └── Check for MALWARE / SOCIAL_ENGINEERING
       │
       ├── Step 3: Compute Overall Verdict
       │           ├── If Google threat detected -> HIGH_RISK (Red)
       │           ├── If Regex pattern matched   -> SUSPICIOUS (Amber)
       │           ├── If URLs present but unverified -> UNVERIFIED (Blue)
       │           └── If no indicators matched  -> SAFE (Green)
       │
       └── Step 4: Check Authentication (req.user)
                   ├── If Logged in -> INSERT INTO scan_history table (returns scanId)
                   └── If Guest     -> Returns scanId: null (not saved to DB)
```

---

### Flow 3: Educational Articles Workflow

```
[ Visitor / Admin ]
       │
       ├── GET /api/articles?category=phishing
       │   └── Public: Returns list of formatted articles
       │
       └── (Admin Only) POST /api/articles or PUT /api/articles/:id
           ├── 1. authenticate middleware verifies JWT cookie
           ├── 2. authorize("admin") verifies role === "admin"
           ├── 3. Zod validates title, category, and markdown content
           └── 4. MySQL INSERT / UPDATE in articles table
```

---

## 5. Mock Viva & Project Defense Questions

### Q1: Why did you use JWT in an httpOnly cookie instead of localStorage?
**Answer:**  
*"Storing tokens in localStorage makes them vulnerable to theft via Cross-Site Scripting (XSS). Any third-party script or injected malicious script can execute `localStorage.getItem('token')`. By using `httpOnly` cookies with `SameSite=lax`, the browser automatically includes the credential in HTTP requests, but client-side JavaScript has zero access to the cookie, completely protecting our session tokens."*

### Q2: How does your password hashing protect user accounts if the database is leaked?
**Answer:**  
*"We hash all passwords with `bcrypt` using 10 salt rounds. A salt is a cryptographically random 16-byte value added to each password before hashing. Even if two users choose the same password, their hashes are completely different. Furthermore, bcrypt incorporates a configurable work factor (cost parameter) that makes brute-force and rainbow table attacks computationally infeasible."*

### Q3: How did you handle Google Safe Browsing API v5 and what was the challenge?
**Answer:**  
*"Google Safe Browsing v5 uses Protocol Buffers (`application/x-protobuf`) over HTTP instead of legacy v4 JSON. Calling standard JSON parsers results in parse failures. To keep the project clean and avoid compiling large protobuf schemas, I implemented a lightweight binary Buffer decoder with a 7-bit varint reader. It reads wire types, field keys, and validates buffer boundaries to extract threat enum flags reliably."*

### Q4: How do you prevent SQL injection in your API?
**Answer:**  
*"All database queries use parameterized placeholders (`?`) via the `mysql2/promise` connection pool. User inputs are never concatenated directly into SQL query strings. MySQL treats parameters strictly as literal data values rather than executable SQL commands."*

### Q5: What role does Zod play in your backend?
**Answer:**  
*"Zod acts as our runtime validation barrier. Even though TypeScript checks types at compile-time, it disappears after compilation into JavaScript. Zod validates incoming HTTP request bodies at runtime, ensuring that names, emails, passwords, and message lengths conform to our strict boundaries before reaching our database queries."*
