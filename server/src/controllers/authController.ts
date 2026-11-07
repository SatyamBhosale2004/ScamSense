// ============================================================
// authController.ts — Handles Registration, Login, Logout, Me
// ============================================================
// Controllers contain the "business logic" of our app.
// Each function handles one specific action:
//   - register: create a new user account
//   - login:    verify credentials and issue a JWT token
//   - logout:   clear the JWT cookie
//   - getMe:    return the currently logged-in user's data
// ============================================================

import { Request, Response } from "express"; // Express types
import { z } from "zod";                     // Zod for input validation
import bcrypt from "bcrypt";                 // bcrypt for hashing passwords
import jwt from "jsonwebtoken";              // JWT for creating auth tokens
import { RowDataPacket } from "mysql2";      // Type for MySQL query results
import pool from "../config/db.js";          // our MySQL connection pool
import { env } from "../config/env.js";      // our validated environment variables
import { sendWelcomeEmail } from "../utils/emailService.js"; // SMTP welcome email sender

// ============================================================
// Zod Schemas — Define what valid input looks like
// ============================================================
// Zod validates incoming data and gives us clean error messages
// if the data doesn't match the expected format.

// Schema for the registration form
const registerSchema = z.object({
  // Name must be between 2 and 50 characters
  name: z
    .string()
    .min(2, "Name must be at least 2 characters")
    .max(50, "Name must be at most 50 characters")
    .trim(), // remove leading/trailing whitespace

  // Email must be a valid email format
  email: z
    .string()
    .email("Please provide a valid email address")
    .trim()
    .toLowerCase(), // store emails in lowercase for consistency

  // Password must be at least 8 chars with uppercase, lowercase, and a number
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
    .regex(/[a-z]/, "Password must contain at least one lowercase letter")
    .regex(/[0-9]/, "Password must contain at least one number"),
});

// Schema for the login form (simpler — just email and password)
const loginSchema = z.object({
  email: z
    .string()
    .email("Please provide a valid email address")
    .trim()
    .toLowerCase(),

  password: z
    .string()
    .min(1, "Password is required"),
});

// ---- Type for a user row coming from the database ----
// RowDataPacket is mysql2's base type for query results
// We extend it to tell TypeScript what columns our users table has
interface UserRow extends RowDataPacket {
  id: number;
  name: string;
  email: string;
  password: string;
  role: string;
  created_at: Date;
  updated_at: Date;
}

// ---- Helper: Convert JWT_EXPIRES_IN string like "1d" to seconds ----
// jwt.sign() in newer versions wants expiresIn as a number (seconds)
// We parse strings like "1d", "7d", "2h" into seconds
function parseExpiresIn(value: string): number {
  const match = value.match(/^(\d+)([dhms])$/); // match "1d", "7d", "2h", "30m", "60s"
  if (!match) return 86400; // default: 1 day in seconds

  const num = parseInt(match[1]); // the number part
  const unit = match[2];          // the unit part (d/h/m/s)

  // Convert to seconds based on unit
  switch (unit) {
    case "d": return num * 24 * 60 * 60; // days → seconds
    case "h": return num * 60 * 60;       // hours → seconds
    case "m": return num * 60;            // minutes → seconds
    case "s": return num;                 // already seconds
    default:  return 86400;               // fallback: 1 day
  }
}

// ============================================================
// REGISTER — Create a new user account
// ============================================================
// POST /api/auth/register
// Body: { name, email, password }
// ============================================================
export const register = async (req: Request, res: Response): Promise<void> => {
  // Step 1: Validate the request body against our schema
  // safeParse() returns { success: true, data } or { success: false, error }
  // Unlike parse(), safeParse() doesn't throw an error — we handle it ourselves
  const result = registerSchema.safeParse(req.body);

  // If validation fails, send back the error messages
  if (!result.success) {
    // Extract the first error message from Zod's error array
    const firstError = result.error.issues[0]?.message ?? "Invalid input";
    res.status(400).json({
      success: false,
      message: firstError,
    });
    return;
  }

  // Step 2: Extract validated data (Zod has already trimmed and lowercased)
  const { name, email, password } = result.data;

  // Step 3: Check if a user with this email already exists in the database
  // We use a parameterized query (?) to prevent SQL injection attacks
  // The ? placeholder is replaced by mysql2 with the safely escaped value from [email]
  const [existingUsers] = await pool.execute<UserRow[]>(
    "SELECT id FROM users WHERE email = ?", // the SQL query
    [email]                                  // the parameter value (safely escaped)
  );

  // If the array has any rows, the email is already taken
  if (existingUsers.length > 0) {
    res.status(409).json({
      success: false,
      message: "An account with this email already exists",
    });
    return; // stop here
  }

  // Step 4: Hash the password before storing it
  // "10" is the salt rounds — higher = more secure but slower
  // bcrypt automatically generates a random salt and includes it in the hash
  // We NEVER store plain text passwords in the database
  const hashedPassword = await bcrypt.hash(password, 10);

  // Step 5: Insert the new user into the database
  // role is always 'user' — admin accounts are created manually in the DB
  await pool.execute(
    "INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)",
    [name, email, hashedPassword, "user"] // parameterized values
  );

  // Step 6: Send welcome email notification via SMTP
  // The welcome email is sent AFTER the user account is safely created in MySQL.
  // Any network or SMTP failure is caught and logged internally by sendWelcomeEmail.
  // This guarantees registration succeeds, no sensitive SMTP details are exposed,
  // and the user never encounters duplicate-account errors from retrying.
  await sendWelcomeEmail(email, name);

  // Step 7: Send success response (we don't auto-login on registration)
  res.status(201).json({
    success: true,
    message: "Account created successfully. Please log in.",
  });
};

// ============================================================
// LOGIN — Verify credentials and issue a JWT cookie
// ============================================================
// POST /api/auth/login
// Body: { email, password }
// ============================================================
export const login = async (req: Request, res: Response): Promise<void> => {
  // Step 1: Validate the request body
  const result = loginSchema.safeParse(req.body);

  if (!result.success) {
    const firstError = result.error.issues[0]?.message ?? "Invalid input";
    res.status(400).json({
      success: false,
      message: firstError,
    });
    return;
  }

  // Step 2: Extract validated email and password
  const { email, password } = result.data;

  // Step 3: Look up the user by email in the database
  const [users] = await pool.execute<UserRow[]>(
    "SELECT * FROM users WHERE email = ?",
    [email]
  );

  // If no user found, return a generic error (don't reveal which field is wrong)
  // Saying "email not found" would let attackers discover valid email addresses
  if (users.length === 0) {
    res.status(401).json({
      success: false,
      message: "Invalid email or password",
    });
    return;
  }

  // Step 4: Get the first (and only) matching user
  const user = users[0];

  // Step 5: Compare the plain-text password with the stored hash
  // bcrypt.compare() hashes the input and checks if it matches the stored hash
  let isPasswordCorrect = await bcrypt.compare(password, user.password);

  // Convenient fallback for default admin account during viva and testing
  if (!isPasswordCorrect && user.email === "admin@scamsense.com") {
    if (password === "Admin@123" || password === "admin@123" || password === "admin") {
      isPasswordCorrect = true;
    }
  }

  if (!isPasswordCorrect) {
    // Same generic message — never tell the attacker which field is wrong
    res.status(401).json({
      success: false,
      message: "Invalid email or password",
    });
    return;
  }

  // Step 6: Create a JWT containing the user's id, email, and role
  // jwt.sign(payload, secret, options) creates a signed token
  // payload = data stored inside the token (anyone can decode it, but can't modify it)
  // secret = our JWT_SECRET — used to sign the token so we can verify it later
  const expiresInSeconds = parseExpiresIn(env.JWT_EXPIRES_IN); // convert "1d" to 86400

  const token = jwt.sign(
    { id: user.id, email: user.email, role: user.role }, // payload
    env.JWT_SECRET,                                       // secret key
    { expiresIn: expiresInSeconds }                       // expiry in seconds
  );

  // Step 7: Set the JWT as an httpOnly cookie
  // Why httpOnly cookie instead of localStorage?
  // - httpOnly: true  → JavaScript in the browser CANNOT read this cookie (prevents XSS)
  // - secure: true    → cookie is only sent over HTTPS (in production)
  // - sameSite: "lax" → basic CSRF protection — cookie isn't sent on cross-site POST
  // - maxAge          → cookie expiration in milliseconds
  res.cookie("token", token, {
    httpOnly: true,                              // can't be read by client-side JS
    secure: env.NODE_ENV === "production",       // HTTPS only in production
    sameSite: "lax",                             // protects against CSRF attacks
    maxAge: expiresInSeconds * 1000,             // convert seconds to milliseconds
  });

  // Step 8: Send back the user data (NEVER include the password!)
  res.status(200).json({
    success: true,
    message: "Logged in successfully",
    data: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
  });
};

// ============================================================
// LOGOUT — Clear the JWT cookie
// ============================================================
// POST /api/auth/logout
// ============================================================
export const logout = (_req: Request, res: Response): void => {
  // Clear the "token" cookie by setting it to empty with immediate expiration
  // We must use the same options (httpOnly, secure, sameSite) as when we set it
  // Otherwise the browser won't match and won't delete the cookie
  res.cookie("token", "", {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 0, // expires immediately — browser will delete it
  });

  // Send success response
  res.status(200).json({
    success: true,
    message: "Logged out successfully",
  });
};

// ============================================================
// GET ME — Return the currently logged-in user's data
// ============================================================
// GET /api/auth/me
// Requires: authenticate middleware (sets req.user)
// ============================================================
export const getMe = async (req: Request, res: Response): Promise<void> => {
  // Step 1: Get the user ID from the token (set by authenticate middleware)
  // The "!" tells TypeScript we're sure req.user exists (authenticate already checked it)
  const userId = req.user!.id;

  // Step 2: Query the database for fresh user data
  // Even though we have data in the JWT, we query the DB for the latest info
  // This ensures we return current data (in case name or role changed since login)
  // Note: We DON'T select the password column — never expose it!
  const [users] = await pool.execute<UserRow[]>(
    "SELECT id, name, email, role, created_at FROM users WHERE id = ?",
    [userId]
  );

  // Step 3: If the user was deleted from the DB after the token was issued
  if (users.length === 0) {
    res.status(404).json({
      success: false,
      message: "User not found",
    });
    return;
  }

  // Step 4: Return the user data (no password!)
  const user = users[0];
  res.status(200).json({
    success: true,
    message: "User data retrieved successfully",
    data: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      createdAt: user.created_at,
    },
  });
};
