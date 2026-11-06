// ============================================================
// authMiddleware.ts — Authentication & Authorization Middleware
// ============================================================
// Middleware functions sit between the incoming request and
// the controller. They can:
//   1. Check if the user is logged in (authenticate)
//   2. Check if the user has the right role (authorize)
// If a check fails, the middleware sends an error response
// and the request never reaches the controller.
// ============================================================

import { Request, Response, NextFunction } from "express"; // Express types for TypeScript
import jwt from "jsonwebtoken";  // library to verify JWT tokens
import { env } from "../config/env.js"; // our validated environment variables

// ---- Extend Express's Request type to include our custom `user` field ----
// By default, Express's Request doesn't have a `user` property.
// We "declare" it here so TypeScript knows about it everywhere.
declare global {
  namespace Express {
    interface Request {
      user?: {
        id: number;    // the user's database ID
        email: string; // the user's email address
        role: string;  // "user" or "admin"
      };
    }
  }
}

// ---- Define the shape of data stored inside our JWT ----
// When we create a token (in authController), we put { id, email, role } inside it.
// This interface tells TypeScript what to expect when we decode the token.
interface JwtPayload {
  id: number;
  email: string;
  role: string;
}

// ============================================================
// authenticate — Checks if the user is logged in
// ============================================================
// How it works:
//   1. Read the JWT from the "token" cookie
//   2. Verify the token using our secret key
//   3. Attach the user data to `req.user`
//   4. Call next() to pass control to the next middleware/controller
// ============================================================
export const authenticate = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  // Step 1: Get the token from the httpOnly cookie named "token"
  const token = req.cookies?.token as string | undefined;

  // Step 2: If no token exists, the user isn't logged in
  if (!token) {
    res.status(401).json({
      success: false,
      message: "Not authenticated. Please log in first.",
    });
    return; // stop here — don't call next()
  }

  try {
    // Step 3: Verify the token — this checks the signature and expiration
    // jwt.verify() throws an error if the token is invalid or expired
    const decoded = jwt.verify(token, env.JWT_SECRET) as JwtPayload;

    // Step 4: Attach the decoded user data to the request object
    // Now any controller after this middleware can access req.user
    req.user = {
      id: decoded.id,
      email: decoded.email,
      role: decoded.role,
    };

    // Step 5: Everything looks good — pass control to the next handler
    next();
  } catch (error) {
    // Token is invalid (tampered, expired, or malformed)
    res.status(401).json({
      success: false,
      message: "Invalid or expired token. Please log in again.",
    });
    return;
  }
};

// ============================================================
// optionalAuthenticate — Populates req.user IF a valid token exists
// ============================================================
// Unlike authenticate(), this middleware NEVER blocks the request.
// If the user is logged in, req.user is set.
// If the user is a guest, req.user remains undefined and next() is called.
// This is used for endpoints like POST /api/analyze that work for both!
// ============================================================
export const optionalAuthenticate = (
  req: Request,
  _res: Response,
  next: NextFunction
): void => {
  // Check if a token exists in cookies
  const token = req.cookies?.token as string | undefined;

  if (!token) {
    // No token — proceed as guest
    return next();
  }

  try {
    // Try to verify the token
    const decoded = jwt.verify(token, env.JWT_SECRET) as JwtPayload;
    req.user = {
      id: decoded.id,
      email: decoded.email,
      role: decoded.role,
    };
  } catch (error) {
    // Invalid/expired token — proceed as guest without error
    req.user = undefined;
  }

  next();
};

// ============================================================
// authorize — Checks if the user has the required role
// ============================================================
// Usage: authorize("admin") or authorize("admin", "user")
// This is a "factory function" — it returns a middleware function.
// We use this AFTER authenticate, so req.user is already set.
// ============================================================
export const authorize = (...roles: string[]) => {
  // Return the actual middleware function
  return (req: Request, res: Response, next: NextFunction): void => {
    // If req.user doesn't exist, authenticate wasn't called first
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: "Not authenticated. Please log in first.",
      });
      return;
    }

    // Check if the user's role is in the list of allowed roles
    if (!roles.includes(req.user.role)) {
      res.status(403).json({
        success: false,
        message: "Forbidden. You do not have permission to access this resource.",
      });
      return;
    }

    // User has the right role — continue to the controller
    next();
  };
};
