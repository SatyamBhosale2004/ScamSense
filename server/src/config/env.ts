// ============================================================
// env.ts — Environment variable validation using Zod
// ============================================================
// We use the "zod" library to define a schema (shape) for our
// environment variables. If any required variable is missing or
// has an invalid value, the server crashes immediately with a
// helpful error message — better to fail early than at runtime!
// ============================================================

import { z } from "zod"; // Zod is our validation library

// ---- Define the expected shape of process.env ----
const envSchema = z.object({
  // Which mode the app runs in: development, test, or production
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),

  // The port our Express server listens on (e.g. 5000)
  PORT: z.coerce.number().int().positive().default(5000),

  // ---- MySQL database connection settings ----
  DB_HOST: z.string().min(1).default("127.0.0.1"),    // database hostname
  DB_PORT: z.coerce.number().int().positive().default(3306), // MySQL default port
  DB_USER: z.string().min(1).default("root"),          // database username
  DB_PASSWORD: z.string().default(""),                 // database password (can be empty for local dev)
  DB_NAME: z.string().min(1).default("scamsense_db"),  // database name

  // ---- JWT (JSON Web Token) settings ----
  // Secret key used to sign/verify tokens — must be at least 32 characters for security
  JWT_SECRET: z
    .string()
    .min(32, "JWT_SECRET must be at least 32 characters long"),

  // How long a token stays valid (e.g. "1d" = 1 day, "2h" = 2 hours)
  JWT_EXPIRES_IN: z.string().default("1d"),

  // ---- Optional Google Safe Browsing API Key ----
  // If provided, embedded links will be checked against Google's threat database
  GOOGLE_SAFE_BROWSING_API_KEY: z.string().optional().default(""),

  // ---- SMTP Email Settings (for Welcome email upon registration) ----
  // Host of the SMTP server (e.g. "smtp.gmail.com", "smtp.ethereal.email")
  SMTP_HOST: z.string().optional().default(""),

  // Port of the SMTP server (e.g. 587 for TLS, 465 for SSL)
  SMTP_PORT: z.coerce.number().int().positive().optional().default(587),

  // Whether to use SSL directly (true for 465, false for 587/STARTTLS)
  SMTP_SECURE: z
    .union([z.boolean(), z.string()])
    .optional()
    .default(false)
    .transform((val) => val === true || val === "true" || val === "1"),

  // SMTP authentication username / email (e.g. your Gmail or Ethereal user)
  SMTP_USER: z.string().optional().default(""),

  // SMTP authentication password (e.g. Google App Password or Ethereal pass)
  SMTP_PASS: z.string().optional().default(""),

  // Sender email address / display name
  EMAIL_FROM: z.string().optional().default(""),

  // Frontend client origin URL for CORS (defaults to Vite dev server)
  CLIENT_URL: z.string().optional().default("http://localhost:5173"),
});

// ---- Validate process.env against our schema ----
// safeParse returns { success: true, data } or { success: false, error }
const parsedEnv = envSchema.safeParse(process.env);

// ---- If validation fails, crash with a clear error message ----
if (!parsedEnv.success) {
  // Build a human-readable list of what went wrong
  const errorMessages = parsedEnv.error.issues.map((issue) => {
    const field = issue.path.join("."); // the env variable name
    return `  ❌ ${field}: ${issue.message}`; // e.g. "❌ JWT_SECRET: must be at least 32 chars"
  });

  // Throw an error so the server won't start with bad config
  throw new Error(
    `\n🚫 Invalid environment configuration:\n${errorMessages.join("\n")}\n`
  );
}

// ---- Export the validated config for the rest of the app ----
// Now we can use `env.PORT`, `env.DB_HOST`, etc. with full type safety
export const env = parsedEnv.data;
