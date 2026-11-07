// ============================================================
// scanRoutes.ts — Routes for Scam Analysis & Scan History
// ============================================================
// Connects URL endpoints to scam analyzer controller functions:
//   Public & User:
//     POST   /api/analyze    → optionalAuthenticate → analyzeMessage()
//   User (Logged-in):
//     GET    /api/scans      → authenticate → getScanHistory()
//     GET    /api/scans/:id  → authenticate → getScanById()
//     DELETE /api/scans/:id  → authenticate → deleteScan()
// ============================================================

import { Router } from "express"; // Router to group related endpoints
import {
  analyzeMessage,
  getScanHistory,
  getScanById,
  deleteScan,
  getAllPlatformScans,
} from "../controllers/scanController.js"; // scan controllers
import { authenticate, optionalAuthenticate, authorize } from "../middleware/authMiddleware.js"; // auth middleware

// ---- Router for /api/scans endpoints ----
export const scanRouter = Router();

// GET /api/scans/all — Admin: view all platform scans across all users
scanRouter.get("/all", authenticate, authorize("admin"), getAllPlatformScans);

// GET /api/scans — View own scan history
scanRouter.get("/", authenticate, getScanHistory);

// GET /api/scans/:id — View single scan details
scanRouter.get("/:id", authenticate, getScanById);

// DELETE /api/scans/:id — Delete a scan record
scanRouter.delete("/:id", authenticate, deleteScan);

// ---- Router for /api/analyze endpoint ----
export const analyzeRouter = Router();

// POST /api/analyze — Analyze a suspicious message (Guest or Authenticated)
analyzeRouter.post("/", optionalAuthenticate, analyzeMessage);

