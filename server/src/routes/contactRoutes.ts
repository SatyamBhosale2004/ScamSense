// ============================================================
// contactRoutes.ts — Routes for Contact Message Endpoints
// ============================================================
// Connects URL endpoints to contact controller functions:
//   Public:
//     POST   /api/contact            → submitContactMessage()
//   Admin Only:
//     GET    /api/contact            → authenticate + authorize("admin") → getAllContactMessages()
//     GET    /api/contact/:id        → authenticate + authorize("admin") → getContactMessageById()
//     PATCH  /api/contact/:id/status → authenticate + authorize("admin") → updateMessageStatus()
//     DELETE /api/contact/:id        → authenticate + authorize("admin") → deleteContactMessage()
// ============================================================

import { Router } from "express"; // Router to group related endpoints
import {
  submitContactMessage,
  getAllContactMessages,
  getContactMessageById,
  updateMessageStatus,
  deleteContactMessage,
} from "../controllers/contactController.js"; // controller functions
import { authenticate, authorize } from "../middleware/authMiddleware.js"; // auth middleware

// ---- Create an Express Router instance ----
const router = Router();

// ---- Public Route (No authentication required) ----

// POST /api/contact — Submit an inquiry or report a scam
router.post("/", submitContactMessage);

// ---- Admin Routes (Login and Admin role required) ----

// GET /api/contact — List all messages with optional ?status= and ?search=
router.get("/", authenticate, authorize("admin"), getAllContactMessages);

// GET /api/contact/:id — View single message details
router.get("/:id", authenticate, authorize("admin"), getContactMessageById);

// PATCH /api/contact/:id/status — Update message status ('new' | 'read' | 'resolved')
router.patch("/:id/status", authenticate, authorize("admin"), updateMessageStatus);

// DELETE /api/contact/:id — Delete a contact inquiry
router.delete("/:id", authenticate, authorize("admin"), deleteContactMessage);

// ---- Export router to be mounted in app.ts ----
export default router;

