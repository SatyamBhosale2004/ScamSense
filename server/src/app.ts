// ============================================================
// app.ts — Express Application Setup
// ============================================================
// This file creates and configures the Express app. It sets up:
//   1. Middleware (JSON parsing, cookies, CORS)
//   2. Routes (auth, articles, quizzes, contact, scan/analyzer, health check)
//   3. Global error handler (catches any unhandled errors)
// The app is exported so server.ts can start listening on a port.
// ============================================================

import express from "express";         // the Express framework
import cookieParser from "cookie-parser"; // middleware to parse cookies from requests
import cors from "cors";              // middleware to allow cross-origin requests
import { env } from "./config/env.js"; // validated environment settings

import authRoutes from "./routes/authRoutes.js";       // our authentication routes
import articleRoutes from "./routes/articleRoutes.js"; // educational articles routes
import quizRoutes from "./routes/quizRoutes.js";       // quiz and questions routes
import contactRoutes from "./routes/contactRoutes.js"; // user contact & inquiry routes
import { analyzeRouter, scanRouter } from "./routes/scanRoutes.js"; // scam analyzer & scan history routes
import { getUserQuizAttempts } from "./controllers/quizController.js"; // user quiz attempts
import { authenticate } from "./middleware/authMiddleware.js";         // auth middleware

// ---- Import types for the error handler ----
import { Request, Response, NextFunction } from "express";

// ---- Create the Express application ----
const app = express();

// ============================================================
// MIDDLEWARE — Functions that process every request
// ============================================================

// Parse JSON request bodies (e.g., { "email": "...", "password": "..." })
// limit: "20kb" prevents someone from sending a massive payload to crash our server
app.use(express.json({ limit: "20kb" }));

// Parse cookies from the Cookie header and make them available as req.cookies
// This is needed because we store our JWT token in an httpOnly cookie
app.use(cookieParser());

// Enable CORS (Cross-Origin Resource Sharing)
// Allows local Vite dev server and configurable production origin
const allowedOrigins = ["http://localhost:5173", "http://127.0.0.1:5173"];
if (env.CLIENT_URL && !allowedOrigins.includes(env.CLIENT_URL)) {
  allowedOrigins.push(env.CLIENT_URL);
}

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (e.g. mobile apps, curl, Postman)
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error(`CORS blocked for origin: ${origin}`));
      }
    },
    credentials: true, // allow cookies to be sent cross-origin
  })
);

// ============================================================
// ROUTES — URL paths mapped to handler functions
// ============================================================

// Health check route — quick way to test if the server is running
app.get("/api/health", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "ScamSense API is running",
  });
});

// Mount authentication routes under /api/auth
//   POST /api/auth/register
//   POST /api/auth/login
//   POST /api/auth/logout
//   GET  /api/auth/me
app.use("/api/auth", authRoutes);

// Mount article routes under /api/articles (Content Manager CRUD + Public browsing)
//   GET    /api/articles       (Public)
//   GET    /api/articles/:id   (Public)
//   POST   /api/articles       (Admin only)
//   PUT    /api/articles/:id   (Admin only)
//   DELETE /api/articles/:id   (Admin only)
app.use("/api/articles", articleRoutes);

// Mount quiz routes under /api/quizzes (Content Manager CRUD + Quiz player & grading)
//   GET    /api/quizzes                (Public)
//   GET    /api/quizzes/:id            (Public/User: hidden answers)
//   GET    /api/quizzes/:id/admin      (Admin only: with answers)
//   POST   /api/quizzes/:id/attempts   (User only: submit & grade)
//   GET    /api/quizzes/attempts/my    (User only: own history)
//   POST   /api/quizzes                (Admin only)
//   PUT    /api/quizzes/:id            (Admin only)
//   DELETE /api/quizzes/:id            (Admin only)
//   POST   /api/quizzes/:id/questions  (Admin only)
//   PUT    /api/quizzes/questions/:qid (Admin only)
//   DELETE /api/quizzes/questions/:qid (Admin only)
app.use("/api/quizzes", quizRoutes);

// Convenience alias endpoint for quiz attempts matching API_CONTRACT.md
//   GET  /api/quiz-attempts
app.get("/api/quiz-attempts", authenticate, getUserQuizAttempts);

// Mount contact routes under /api/contact (Public inquiry submission + Admin review)
//   POST   /api/contact            (Public: submit inquiry)
//   GET    /api/contact            (Admin only: list messages)
//   GET    /api/contact/:id        (Admin only: read message)
//   PATCH  /api/contact/:id/status (Admin only: update status)
//   DELETE /api/contact/:id        (Admin only: delete message)
app.use("/api/contact", contactRoutes);

// Mount scam analyzer and personal scan history routes
//   POST   /api/analyze    (Public & User: analyze suspicious message via regex & Google Safe Browsing)
//   GET    /api/scans      (User only: personal scan history)
//   GET    /api/scans/:id  (User only: view scan details)
//   DELETE /api/scans/:id  (User only: delete scan from history)
app.use("/api/analyze", analyzeRouter);
app.use("/api/scans", scanRouter);

// ============================================================
// GLOBAL ERROR HANDLER — Catches any unhandled errors
// ============================================================
// Express 5 automatically catches errors thrown in async route handlers
// and passes them here. This middleware MUST have exactly 4 parameters
// (err, req, res, next) — that's how Express knows it's an error handler.
// ============================================================
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  // Log the full error to the server console for debugging
  console.error("🔥 Unhandled Error:", err.message);
  console.error(err.stack); // print the full stack trace

  // Send a generic error response to the client
  // Never expose internal error details in production!
  res.status(500).json({
    success: false,
    message: "Something went wrong on the server. Please try again later.",
  });
});

// ---- Export the configured app ----
export default app;
