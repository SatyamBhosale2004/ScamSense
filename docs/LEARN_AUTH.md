# ScamSense — Learn Auth (Line-by-Line Code Explanation)

This document explains every file in the auth system. Read this when reproducing the project from blank, or when preparing for your presentation.

---

## Table of Contents

1. [The Big Picture — How Auth Works](#1-the-big-picture)
2. [config/env.ts — Environment Validation](#2-configenvts)
3. [config/db.ts — Database Connection Pool](#3-configdbts)
4. [middleware/authMiddleware.ts — Authentication & Authorization](#4-middlewareauthMiddlewarets)
5. [controllers/authController.ts — Auth Business Logic](#5-controllersauthControllerts)
6. [routes/authRoutes.ts — Route Definitions](#6-routesauthRoutests)
7. [app.ts — Express App Setup](#7-appts)
8. [server.ts — Starting the Server](#8-serverts)
9. [db/schema.sql — Database Schema](#9-dbschemasql)
10. [Key Concepts for Presentation](#10-key-concepts)

---

## 1. The Big Picture

### What is Authentication vs Authorization?

| Term | Meaning | Example |
|------|---------|---------|
| **Authentication** | "Who are you?" | Login with email + password |
| **Authorization** | "What can you do?" | Admin can create quizzes, user cannot |

### How JWT Auth Works (The Full Flow)

```
REGISTER FLOW:
┌─────────┐    POST /register     ┌─────────┐    INSERT INTO users    ┌─────────┐
│  React   │ ──────────────────→  │ Express  │ ────────────────────→  │  MySQL  │
│ Frontend │    {name,email,pass} │ Backend  │    (hashed password)   │   DB    │
│          │ ←──────────────────  │          │ ←────────────────────  │         │
└─────────┘    201: "Created"     └─────────┘    OK                   └─────────┘

LOGIN FLOW:
┌─────────┐    POST /login        ┌─────────┐    SELECT * WHERE email=? ┌─────────┐
│  React   │ ──────────────────→  │ Express  │ ──────────────────────→  │  MySQL  │
│ Frontend │    {email, pass}     │ Backend  │    bcrypt.compare()      │   DB    │
│          │ ←──────────────────  │          │ ←──────────────────────  │         │
└─────────┘    200 + Set-Cookie:  └─────────┘    user row               └─────────┘
               token=jwt...

PROTECTED REQUEST FLOW (e.g., GET /me):
┌─────────┐    GET /me            ┌──────────────┐      ┌────────────┐      ┌──────────┐
│  React   │ ──────────────────→  │ authenticate │ ───→ │ authorize  │ ───→ │ getMe    │
│ Frontend │    Cookie: token=jwt │ middleware   │      │ middleware │      │ controller│
│          │ ←──────────────────  │ (verify JWT) │      │ (check role│      │ (DB query)│
└─────────┘    200: user data     └──────────────┘      └────────────┘      └──────────┘
```

### What is a JWT?

A JWT (JSON Web Token) has 3 parts separated by dots:

```
eyJhbGciOi.eyJpZCI6MSwiZW1ha.SflKxwRJSMeKKF2QT4fw
 ↑ HEADER     ↑ PAYLOAD              ↑ SIGNATURE
 (algorithm)  (your data: id,email)  (proof it's not tampered)
```

- **Header**: Says which algorithm was used to sign (HS256)
- **Payload**: Contains your data (user id, email, role, expiry time)
- **Signature**: Created using our JWT_SECRET — proves the token hasn't been modified

> Anyone can DECODE a JWT and read the payload. But only our server (which has the JWT_SECRET) can CREATE or VERIFY a valid signature. That's the security.

### Why httpOnly Cookie Instead of localStorage?

| Storage | XSS Attack Risk | How It's Sent |
|---------|-----------------|---------------|
| localStorage | ❌ JS can read it → attacker's injected script can steal it | Manually in headers |
| httpOnly cookie | ✅ JS CANNOT read it → safe from XSS | Automatically by browser |

We chose httpOnly cookies because they're automatically secure against XSS attacks.

---

## 2. config/env.ts

**Purpose:** Validates that all required environment variables exist before the server starts. If any are missing or wrong, the server crashes immediately with a clear error.

**Why it matters:** Without this, your server might start and then crash later when it tries to use a missing DB password. Better to fail fast.

```typescript
import { z } from "zod";
```
> Imports Zod — a validation library. Same idea as form validation on a website, but for our server config.

```typescript
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
```
> Creates a "schema" (blueprint). `NODE_ENV` can only be one of three values. `.default("development")` means if it's not set, use "development".

```typescript
  PORT: z.coerce.number().int().positive().default(5000),
```
> `z.coerce.number()` — environment variables are always strings (e.g., `"5000"`). `.coerce` converts the string to a number automatically. `.int()` ensures it's a whole number. `.positive()` ensures it's > 0.

```typescript
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
```
> The secret key for signing JWTs. Must be at least 32 chars for security. If someone guesses this, they can forge tokens and pretend to be any user.

```typescript
  JWT_EXPIRES_IN: z.string().default("1d"),
```
> How long a JWT is valid. "1d" = 1 day. After this, the user must login again.

```typescript
const parsedEnv = envSchema.safeParse(process.env);
```
> `process.env` contains ALL environment variables on your machine. `safeParse()` checks if they match our schema. Returns `{ success: true, data: {...} }` or `{ success: false, error: {...} }`.

```typescript
if (!parsedEnv.success) {
  const errorMessages = parsedEnv.error.issues.map((issue) => {
    const field = issue.path.join(".");
    return `  ${field}: ${issue.message}`;
  });
  throw new Error(`Invalid environment config:\n${errorMessages.join("\n")}`);
}
```
> If validation failed, loop through each error and build a readable message, then `throw` stops the server. Example output:
> ```
> Error: Invalid environment config:
>   JWT_SECRET: JWT_SECRET must be at least 32 characters
> ```

```typescript
export const env = parsedEnv.data;
```
> Export the validated data. Other files import this: `import { env } from "./config/env.js"` and use `env.PORT`, `env.JWT_SECRET`, etc. TypeScript knows exactly what properties exist.

---

## 3. config/db.ts

**Purpose:** Creates a MySQL connection pool that all controllers share.

```typescript
import mysql from "mysql2/promise";
```
> `mysql2` is the MySQL driver for Node.js. `/promise` gives us async/await support instead of callbacks.

```typescript
import { env } from "./env.js";
```
> Import our validated config. Note the `.js` extension — required because we use ESM (ES Modules) with `"type": "module"` in package.json.

```typescript
const pool = mysql.createPool({
  host: env.DB_HOST,
  port: env.DB_PORT,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  database: env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
});
```
> **Why a pool?** Imagine a restaurant kitchen. Without a pool, you hire a new chef for every order and fire them after. With a pool, you keep 10 chefs (connections) always ready. Much faster.
>
> - `waitForConnections: true` — if all 10 connections are busy, new requests wait in line instead of getting an error
> - `connectionLimit: 10` — max 10 simultaneous database connections

```typescript
export default pool;
```
> Export as default. Usage: `import pool from "../config/db.js";` then `pool.execute("SQL", [params])`.

---

## 4. middleware/authMiddleware.ts

**Purpose:** Two middleware functions that protect routes.

### What is Middleware?

Middleware = a function that runs BETWEEN the request arriving and the controller handling it.

```
Request → [middleware 1] → [middleware 2] → Controller → Response
            ↓ (if fail)
         401/403 Response
```

### The authenticate function

```typescript
import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
```
> Import Express types and JWT library.

```typescript
interface JwtPayload {
  id: number;
  email: string;
  role: string;
}
```
> TypeScript interface — tells the compiler what data our JWT contains. Not enforced at runtime, just for type checking.

```typescript
declare global {
  namespace Express {
    interface Request {
      user?: JwtPayload;
    }
  }
}
```
> **Declaration merging** — Express's `Request` type doesn't have a `.user` property by default. This tells TypeScript: "We're adding a `user` property to every Request object." The `?` means it's optional (undefined when not logged in).

```typescript
export const authenticate = (req: Request, res: Response, next: NextFunction): void => {
```
> A middleware function MUST take `(req, res, next)`. The `next` function passes control to the next middleware or controller. If we don't call `next()`, the request stops here.

```typescript
  const token = req.cookies.token;
```
> Read the JWT from cookies. `cookie-parser` middleware (set up in app.ts) makes `req.cookies` available. We named our cookie `"token"` when we set it in login.

```typescript
  if (!token) {
    res.status(401).json({ success: false, message: "Not logged in. Please login first." });
    return;
  }
```
> No cookie = not logged in. Return 401 (Unauthorized). `return` stops execution — don't call `next()`.

```typescript
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as JwtPayload;
```
> `jwt.verify()` does two checks:
> 1. Was this token signed with OUR secret? (not tampered with)
> 2. Has the token expired?
>
> If either fails, it throws an error (caught by `catch`). `as JwtPayload` tells TypeScript the decoded data matches our interface.

```typescript
    req.user = decoded;
    next();
```
> Attach the decoded payload to `req.user` so controllers can access `req.user.id`, `req.user.role`, etc. Then call `next()` to continue to the controller.

```typescript
  } catch (error) {
    res.status(401).json({ success: false, message: "Invalid or expired token. Please login again." });
  }
```
> Token was tampered with or expired. Return 401.

### The authorize function

```typescript
export const authorize = (...roles: string[]) => {
  return (req: Request, res: Response, next: NextFunction): void => {
```
> **Higher-order function** — a function that returns a function. Why? Because we need to pass the allowed roles: `authorize("admin")` returns a middleware that only allows admins. The `...roles` syntax (rest parameters) collects all arguments into an array.

```typescript
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ success: false, message: "Access denied. You don't have permission." });
      return;
    }
    next();
```
> Check if the user's role is in the allowed list. 403 (Forbidden) = "You're logged in, but you don't have permission." Different from 401 (Unauthorized) = "You're not logged in at all."

**Usage example:**
```typescript
// Only admin can access this route:
router.post("/question", authenticate, authorize("admin"), createQuestion);

// Both user and admin can access this route:
router.get("/question", authenticate, authorize("admin", "user"), getQuestions);
```

---

## 5. controllers/authController.ts

**Purpose:** Contains the business logic for all four auth operations.

### Zod Schemas (Validation)

```typescript
const registerSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").max(50, "...").trim(),
  email: z.string().email("Please provide a valid email address").trim().toLowerCase(),
  password: z.string()
    .min(8, "Password must be at least 8 characters")
    .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
    .regex(/[a-z]/, "Password must contain at least one lowercase letter")
    .regex(/[0-9]/, "Password must contain at least one number"),
});
```
> This schema defines what valid registration data looks like:
> - `.trim()` removes whitespace from start/end: `"  Satyam  "` → `"Satyam"`
> - `.toLowerCase()` normalizes email: `"Satyam@GMAIL.com"` → `"satyam@gmail.com"`
> - `.regex(/[A-Z]/)` checks if at least one uppercase letter exists
>
> This is **server-side validation** — even if the frontend has validation, we validate again here because someone could send requests directly to our API (using Postman or curl).

### UserRow Interface

```typescript
interface UserRow extends RowDataPacket {
  id: number;
  name: string;
  email: string;
  password: string;
  role: string;
  created_at: Date;
  updated_at: Date;
}
```
> When we query MySQL, `mysql2` returns rows as `RowDataPacket` objects. This interface tells TypeScript what columns to expect so we get autocomplete: `user.name`, `user.email`, etc.

### parseExpiresIn helper

```typescript
function parseExpiresIn(value: string): number {
  const match = value.match(/^(\d+)([dhms])$/);
  if (!match) return 86400;
  const num = parseInt(match[1]);
  const unit = match[2];
  switch (unit) {
    case "d": return num * 24 * 60 * 60;
    case "h": return num * 60 * 60;
    case "m": return num * 60;
    case "s": return num;
    default:  return 86400;
  }
}
```
> Converts strings like `"1d"` into seconds (`86400`). The regex `/^(\d+)([dhms])$/` matches: start `^`, one or more digits `(\d+)`, one letter from d/h/m/s `([dhms])`, end `$`. The parentheses create "capture groups" stored in `match[1]` and `match[2]`.

### register function

```typescript
export const register = async (req: Request, res: Response): Promise<void> => {
```
> `async` because we use `await` for database calls. Returns `Promise<void>` because Express doesn't use the return value — we send responses via `res.json()`.

```typescript
  const result = registerSchema.safeParse(req.body);
  if (!result.success) {
    const firstError = result.error.issues[0]?.message ?? "Invalid input";
    res.status(400).json({ success: false, message: firstError });
    return;
  }
```
> Validate the request body. If invalid, return the first error message. `400` = Bad Request (client sent bad data). The `?.` is optional chaining (doesn't crash if issues[0] is undefined). `??` is nullish coalescing (use "Invalid input" if left side is null/undefined).

```typescript
  const [existingUsers] = await pool.execute<UserRow[]>(
    "SELECT id FROM users WHERE email = ?",
    [email]
  );
```
> **Parameterized query** — the `?` is a placeholder. mysql2 replaces it with the safely escaped value from `[email]`. This prevents SQL injection:
> - Bad: `"SELECT * FROM users WHERE email = '" + email + "'"` (attacker could inject SQL!)
> - Good: `"SELECT * FROM users WHERE email = ?"` with `[email]` (mysql2 escapes it)
>
> `pool.execute()` returns `[rows, fieldInfo]` — we destructure to get just `rows`.

```typescript
  const hashedPassword = await bcrypt.hash(password, 10);
```
> Hash the password. `10` = salt rounds (2^10 = 1024 iterations). The hash looks like `$2b$10$95Yxp7...`. Even if someone steals the database, they can't reverse the hash to get the password.

```typescript
  await pool.execute(
    "INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)",
    [name, email, hashedPassword, "user"]
  );
```
> Insert the new user. Role is always `"user"` — admin accounts are created directly in the database by running an INSERT query manually.

### login function

```typescript
  const isPasswordCorrect = await bcrypt.compare(password, user.password);
```
> `bcrypt.compare()` hashes the input password and checks if it matches the stored hash. Returns `true` or `false`. We don't decrypt the stored hash (that's impossible with bcrypt — it's one-way).

```typescript
  const token = jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    env.JWT_SECRET,
    { expiresIn: expiresInSeconds }
  );
```
> Create a JWT token. `jwt.sign(payload, secret, options)`:
> - **payload**: The data stored IN the token (user id, email, role)
> - **secret**: Our JWT_SECRET key — used to create the signature
> - **expiresIn**: After this many seconds, the token becomes invalid

```typescript
  res.cookie("token", token, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: expiresInSeconds * 1000,
  });
```
> Set the JWT as a browser cookie:
> - `"token"` — cookie name (we read this in authenticate middleware)
> - `httpOnly: true` — **most important** — JavaScript CANNOT access this cookie. Prevents XSS attacks from stealing the token.
> - `secure: true` — cookie only sent over HTTPS (enabled in production only, not in localhost dev)
> - `sameSite: "lax"` — cookie not sent on cross-site POST requests (basic CSRF protection)
> - `maxAge` — cookie expiry in milliseconds (we convert seconds × 1000)

### logout function

```typescript
  res.cookie("token", "", {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 0,
  });
```
> Set the cookie to empty string with `maxAge: 0` — browser deletes it immediately. The options (httpOnly, secure, sameSite) MUST match what we used when setting the cookie, otherwise the browser won't recognize which cookie to delete.

### getMe function

```typescript
  const userId = req.user!.id;
```
> The `!` is TypeScript's "non-null assertion". We're telling TypeScript: "I know `req.user` is not undefined because the authenticate middleware already checked it." Without `!`, TypeScript would complain because `req.user` is typed as `JwtPayload | undefined`.

```typescript
  const [users] = await pool.execute<UserRow[]>(
    "SELECT id, name, email, role, created_at FROM users WHERE id = ?",
    [userId]
  );
```
> We query the database even though we already have data in the JWT. Why? Because the user's name or role might have changed since the JWT was created. The JWT data is a "snapshot" from login time.
>
> Notice we DON'T select `password` — we should never include it in a response.

---

## 6. routes/authRoutes.ts

**Purpose:** Maps URL paths to controller functions.

```typescript
import { Router } from "express";
```
> `Router()` creates a mini-app that we can attach routes to. It's like a sub-section of our main app.

```typescript
const router = Router();

router.post("/register", register);
router.post("/login", login);
router.post("/logout", logout);
router.get("/me", authenticate, getMe);
```
> Each line says: "When an HTTP request matching this method and path arrives, run this function."
>
> - `router.post("/register", register)` → POST request to `/register` → run `register()` controller
> - `router.get("/me", authenticate, getMe)` → GET request to `/me` → first run `authenticate` middleware → if it calls `next()` → then run `getMe` controller

```typescript
export default router;
```
> Export the router. In app.ts we mount it: `app.use("/api/auth", authRoutes)`. So `/register` becomes `/api/auth/register`.

---

## 7. app.ts

**Purpose:** Creates and configures the Express application.

```typescript
import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import authRoutes from "./routes/authRoutes.js";
```
> Import Express framework, cookie parsing middleware, CORS middleware, and our routes.

```typescript
const app = express();
```
> Creates an Express application instance. This is the core object — we add middleware and routes to it.

```typescript
app.use(express.json({ limit: "20kb" }));
```
> Parse incoming JSON request bodies. When frontend sends `{ "email": "..." }`, this middleware makes it available as `req.body`. The `limit: "20kb"` prevents someone from sending a 100MB payload to crash our server.

```typescript
app.use(cookieParser());
```
> Parse cookies from the `Cookie` HTTP header. Without this, `req.cookies` would be undefined. We need it because our JWT is stored in a cookie.

```typescript
app.use(cors({
  origin: "http://localhost:5173",
  credentials: true,
}));
```
> **CORS** (Cross-Origin Resource Sharing) — browsers block requests from one domain to another by default. Our React runs on `localhost:5173` and API on `localhost:5000` — different ports = different "origins."
> - `origin` — which frontend URL is allowed to make requests
> - `credentials: true` — allow cookies to be sent cross-origin (needed for our httpOnly cookie)

```typescript
app.use("/api/auth", authRoutes);
```
> **Mount** the auth routes under `/api/auth`. So routes defined as `/register` in authRoutes.ts become `/api/auth/register`.

```typescript
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error("🔥 Unhandled Error:", err.message);
  console.error(err.stack);
  res.status(500).json({
    success: false,
    message: "Something went wrong on the server. Please try again later.",
  });
});
```
> **Global error handler** — if any route throws an error that isn't caught, Express passes it here. This middleware MUST have exactly 4 parameters `(err, req, res, next)` — that's how Express identifies it as an error handler (not a regular middleware). We log the real error to console (for debugging) but send a generic message to the client (never expose internal details!).

---

## 8. server.ts

**Purpose:** Starts the HTTP server.

```typescript
import "dotenv/config";
```
> Loads variables from `.env` file into `process.env`. This MUST be the first import so env variables are available when other files (like env.ts) run.

```typescript
import app from "./app.js";
```
> Import our configured Express app.

```typescript
const PORT = Number(process.env.PORT ?? 5000);
```
> Get port from environment or default to 5000. `??` is nullish coalescing — use 5000 if PORT is null/undefined.

```typescript
app.listen(PORT, () => {
  console.log(`ScamSense API running at http://localhost:${PORT}`);
});
```
> Start the HTTP server. `listen()` tells the OS: "Forward any requests on this port to my app." The callback runs once the server is ready.

### Why separate app.ts and server.ts?

- `app.ts` creates and configures the Express app
- `server.ts` starts the server

This separation lets us import `app` in tests without actually starting a server. Good practice.

---

## 9. db/schema.sql

```sql
CREATE DATABASE IF NOT EXISTS scamsense_db;
```
> Create the database. `IF NOT EXISTS` prevents errors if you run the script twice.

```sql
USE scamsense_db;
```
> Switch to our database. All following SQL runs against this database.

```sql
CREATE TABLE IF NOT EXISTS users (
  id         INT           AUTO_INCREMENT PRIMARY KEY,
```
> `INT AUTO_INCREMENT PRIMARY KEY` — integer that auto-increments (1, 2, 3...) and is the unique identifier for each row.

```sql
  name       VARCHAR(50)   NOT NULL,
  email      VARCHAR(100)  NOT NULL UNIQUE,
```
> `VARCHAR(50)` — variable-length string up to 50 chars. `NOT NULL` — can't be empty. `UNIQUE` — no two users can have the same email.

```sql
  password   VARCHAR(255)  NOT NULL,
```
> `VARCHAR(255)` — bcrypt hashes are about 60 chars, but we use 255 for safety. This stores the HASH, never the plain password.

```sql
  role       ENUM('user', 'admin') NOT NULL DEFAULT 'user',
```
> `ENUM` — the value can ONLY be 'user' or 'admin'. Any other value is rejected by MySQL. `DEFAULT 'user'` — if not specified, new users are 'user'.

```sql
  created_at TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
```
> `CURRENT_TIMESTAMP` — MySQL automatically sets the current date/time when a row is inserted. `ON UPDATE CURRENT_TIMESTAMP` — automatically updates `updated_at` whenever the row is modified.

---

## 10. Key Concepts for Presentation

### "What is bcrypt?"
> bcrypt is a password hashing algorithm. It converts a plain text password like `"Admin@123"` into a hash like `"$2b$10$95Yxp7..."`. It's one-way — you can't reverse the hash to get the password. When a user logs in, we hash their input and compare the two hashes.

### "Why did we remove the hardcoded admin password fallback?"
> Early prototypes sometimes include hardcoded fallback checks (e.g. `if (password === 'Admin@123')`). In production applications, hardcoded credentials are a critical security vulnerability. In ScamSense, all passwords—including the pre-seeded admin account—are verified strictly via `bcrypt.compare` against the hashed value stored in the database. The initial default password (`Admin@123`) is documented for local academic evaluation and must be updated prior to public deployment.

### "What is JWT?"
> JWT (JSON Web Token) is a signed token containing user data. After login, we create a JWT with the user's id, email, and role. The server signs it with a secret key. On every protected request, the server verifies the signature to ensure the token hasn't been tampered with.

### "Why httpOnly cookies?"
> httpOnly cookies can't be read by JavaScript. If an attacker injects malicious JavaScript into our site (XSS attack), they can't steal the JWT because JavaScript can't access httpOnly cookies. With localStorage, they could steal it with one line: `localStorage.getItem("token")`.

### "What is RBAC?"
> Role-Based Access Control. Each user has a role ('user' or 'admin'). Our `authorize` middleware checks the role before allowing access to protected routes. Admin can manage quiz questions; users can only take quizzes.

### "What is SQL injection and how do you prevent it?"
> SQL injection is when an attacker puts SQL code in an input field. For example, entering `' OR 1=1 --` as an email could trick a badly-written query into returning all users. We prevent it by using parameterized queries (`?` placeholders) — mysql2 automatically escapes special characters.

### "What is Zod?"
> Zod is a TypeScript-first validation library. We define schemas (blueprints) for what valid data looks like, and Zod checks if incoming data matches. If it doesn't, Zod gives us clear error messages. We use it for both environment variables (env.ts) and request bodies (authController.ts).

### "What is CORS?"
> Cross-Origin Resource Sharing. Browsers block requests from one origin (domain:port) to another for security. Our React app (localhost:5173) and API (localhost:5000) are different origins. We configure CORS on the server to explicitly allow our frontend's origin.

### "What is middleware in Express?"
> Middleware is a function that runs between the request arriving and the controller handling it. Think of it as a security checkpoint. Our `authenticate` middleware checks the JWT token. Our `authorize` middleware checks the user's role. If they pass, `next()` is called and the request continues. If they fail, the middleware sends an error response and the controller never runs.

---

## 11. Frontend Integration (`AuthContext.tsx` & `LoginPage.tsx`)

### 1. Global Auth Context (`AuthContext.tsx`)

File: `client/src/context/AuthContext.tsx`

**Why do we need a Context?**
Without Context, every page (Navbar, ScanPage, AdminDashboard) would have to independently check if the user is logged in. React Context acts as a global store:

```tsx
const AuthContext = createContext<AuthContextType | undefined>(undefined);
```

- When the application mounts, `useEffect` immediately calls `GET /api/auth/me` with `{ credentials: "include" }`.
- If a valid session cookie exists, the user state (`id`, `name`, `email`, `role`) is populated.
- When the user clicks **Logout**, `POST /api/auth/logout` clears the cookie and resets `user` to `null`.

**Critical Concept: `{ credentials: "include" }`**
By default, the browser's `fetch()` API does NOT send cookies cross-origin or across proxies. Passing `{ credentials: "include" }` forces the browser to send the `httpOnly` `token` cookie with the request.

---

### 2. Login & Registration Component (`LoginPage.tsx`)

File: `client/src/pages/LoginPage.tsx`

- Uses a clean Pearl White (`#F2F4FE`) card layout matching the Contact Page.
- Features high-contrast black text inputs (`lightInputStyles`).
- Includes a simple Tab switcher:
  1. **Sign In:** Submits `POST /api/auth/login`. On success, redirects to `/scan`.
  2. **Create Account:** Submits `POST /api/auth/register`. On success, records the user in MySQL `users` table, triggers the SMTP welcome email, and automatically switches to the Sign In tab.
- Pre-seeded Demo Credentials hint:
  - **Admin:** `admin@scamsense.com` / `Admin@123`

---

### 3. Role-Based Navigation & Admin Dashboard (`/admin`)

File: `client/src/pages/admin/AdminDashboard.tsx`

- If logged in as an **Admin** (`role === 'admin'`), the Navbar reveals an **Admin** link.
- The Admin Dashboard allows reviewing public inquiries submitted on the Contact page, searching keywords, and deleting inquiries via `DELETE /api/contact/:id`.


