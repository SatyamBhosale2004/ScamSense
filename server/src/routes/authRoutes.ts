// ============================================================
// authRoutes.ts — Routes for Authentication Endpoints
// ============================================================
// A "route" connects a URL path + HTTP method to a controller
// function. Think of it as a map:
//   POST /register  →  authController.register()
//   POST /login     →  authController.login()
//   POST /logout    →  authController.logout()
//   GET  /me        →  authenticate middleware → authController.getMe()
// ============================================================

import { Router } from "express"; // Express Router groups related routes together
import { register, login, logout, getMe } from "../controllers/authController.js"; // our controller functions
import { optionalAuthenticate } from "../middleware/authMiddleware.js"; // middleware to verify JWT if present

// ---- Create a new router instance ----
const router = Router();

// ---- Public routes (no authentication needed) ----

// POST /api/auth/register — Create a new user account
router.post("/register", register);

// POST /api/auth/login — Log in and get a JWT cookie
router.post("/login", login);

// POST /api/auth/logout — Clear the JWT cookie (POST because it changes state)
router.post("/logout", logout);

// ---- Profile / Session route ----

// GET /api/auth/me — Get the current user's data (or data: null if guest)
// Uses optionalAuthenticate so guests receive 200 with data: null rather than
// polluting browser consoles with red 401 error messages on initial app load.
router.get("/me", optionalAuthenticate, getMe);

// ---- Export the router so app.ts can mount it ----
export default router;
