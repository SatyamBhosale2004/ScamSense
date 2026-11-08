// ============================================================
// scanController.ts — Handles Scam Message Analysis & History
// ============================================================
// This controller provides:
//   1. analyzeMessage: Public endpoint (guests & users) to scan text.
//      - Runs simple Regex Pattern matching
//      - Extracts URLs and checks Google Safe Browsing v5
//      - Generates simple verdict (SAFE, SUSPICIOUS, HIGH_RISK, UNVERIFIED)
//      - Saves to database ONLY if user is logged in
//   2. getScanHistory: Logged-in user views their own past scans
//   3. getScanById:    Logged-in user views an individual scan record
//   4. deleteScan:     Logged-in user deletes an individual scan record
// ============================================================

import { Request, Response } from "express"; // Express types
import { z } from "zod";                     // Zod validation library
import { RowDataPacket, ResultSetHeader } from "mysql2"; // MySQL types
import pool from "../config/db.js";          // MySQL database connection pool
import { checkRegexPatterns } from "../utils/regexAnalyzer.js"; // Regex checker
import { extractUrls, checkUrlsWithGoogleSafeBrowsing } from "../utils/googleSafeBrowsing.js"; // Google URL checker

// ============================================================
// Zod Schema — Input Validation
// ============================================================
const analyzeSchema = z.object({
  text: z
    .string()
    .min(3, "Message text must be at least 3 characters long")
    .max(4000, "Message text cannot exceed 4000 characters")
    .trim(),
});

// ---- Interface for MySQL Scan row ----
interface ScanRow extends RowDataPacket {
  id: number;
  user_id: number;
  message_text: string;
  verdict: "SAFE" | "SUSPICIOUS" | "HIGH_RISK" | "UNVERIFIED";
  matched_patterns: string;
  created_at: Date;
}

// ============================================================
// 1. ANALYZE MESSAGE — Public & Authenticated endpoint
// ============================================================
// POST /api/analyze
// Body: { text: "Your message goes here" }
// ============================================================
export const analyzeMessage = async (
  req: Request,
  res: Response
): Promise<void> => {
  // Step 1: Validate incoming request body
  const validation = analyzeSchema.safeParse(req.body);

  if (!validation.success) {
    const errorMsg = validation.error.issues[0]?.message ?? "Invalid input";
    res.status(400).json({
      success: false,
      message: errorMsg,
    });
    return;
  }

  const { text } = validation.data;

  // Step 2: Run Regex pattern matching on text
  const regexFindings = checkRegexPatterns(text);

  // Step 3: Extract URLs from the message
  const extractedUrls = extractUrls(text);

  // Step 4: Query Google Safe Browsing API v5 on extracted URLs
  const googleReport = await checkUrlsWithGoogleSafeBrowsing(extractedUrls);

  // Step 5: Simple and explainable verdict rule:
  // - HIGH_RISK: Google Safe Browsing confirms an unsafe URL
  // - SUSPICIOUS: One or more predefined regex patterns match
  // - UNVERIFIED: URLs are present but Google checking was unavailable or not configured
  // - SAFE: No suspicious patterns detected and URL checking is either not required or completed without a known threat
  let verdict: "SAFE" | "SUSPICIOUS" | "HIGH_RISK" | "UNVERIFIED" = "SAFE";
  const hasUncheckedUrl = googleReport.urlsChecked.some((u) => u.isThreat === null);

  if (googleReport.hasUnsafeUrl) {
    verdict = "HIGH_RISK";
  } else if (regexFindings.length > 0) {
    verdict = "SUSPICIOUS";
  } else if (
    extractedUrls.length > 0 &&
    (googleReport.status === "NOT_CONFIGURED" || googleReport.status === "UNAVAILABLE" || hasUncheckedUrl)
  ) {
    verdict = "UNVERIFIED";
  } else {
    verdict = "SAFE";
  }

  // Step 6: Select clear explanatory note & authenticity disclaimer
  const disclaimer = "SAFE indicates that no known scam indicators were detected; it is not a guarantee that the message is genuine.";
  let note = "No known scam patterns or unsafe URLs were detected in our checks.";
  if (verdict === "UNVERIFIED") {
    note = "Links were detected in this message, but Google Safe Browsing could not verify them (API key missing or service unavailable). Do not assume these links are safe.";
  } else if (verdict === "SUSPICIOUS") {
    note = "One or more common scam patterns were detected in this message. Exercise extreme caution.";
  } else if (verdict === "HIGH_RISK") {
    note = "Google Safe Browsing identified one or more links in this message as known malicious threats. Do NOT click these links.";
  }

  // Step 7: Package the result object
  const analysisResult = {
    verdict,
    regexFindings,
    extractedUrls,
    googleSafeBrowsing: googleReport,
    note,
    disclaimer,
  };

  // Step 8: Check if the user is authenticated
  // - Logged-in users: Save scan to database linked to their user_id
  // - Guests: Analyze on the fly, do NOT save to database
  let scanId: number | null = null;

  if (req.user && req.user.id) {
    const userId = req.user.id;
    const serializedData = JSON.stringify(analysisResult);

    const [insertResult] = await pool.execute<ResultSetHeader>(
      "INSERT INTO scans (user_id, message_text, verdict, matched_patterns) VALUES (?, ?, ?, ?)",
      [userId, text, verdict, serializedData]
    );

    scanId = insertResult.insertId;
  }

  // Step 9: Send response
  res.status(200).json({
    success: true,
    message: "Analysis completed successfully",
    scanId, // null for guests, numeric ID for logged-in users
    data: analysisResult,
  });
};

// ============================================================
// 2. GET SCAN HISTORY — Logged-in User
// ============================================================
// GET /api/scans
// Requires: authenticate middleware
// ============================================================
export const getScanHistory = async (
  req: Request,
  res: Response
): Promise<void> => {
  // Read authenticated user's ID
  const userId = req.user!.id;

  // Query scans belonging strictly to this user, newest first
  const [scans] = await pool.execute<ScanRow[]>(
    "SELECT id, message_text, verdict, created_at FROM scans WHERE user_id = ? ORDER BY created_at DESC",
    [userId]
  );

  res.status(200).json({
    success: true,
    message: "Scan history retrieved successfully",
    data: scans,
  });
};

// ============================================================
// 3. GET SCAN BY ID — Logged-in User
// ============================================================
// GET /api/scans/:id
// Requires: authenticate middleware
// ============================================================
export const getScanById = async (
  req: Request,
  res: Response
): Promise<void> => {
  // Validate scan ID from URL parameter
  const scanId = parseInt(req.params.id as string, 10);
  if (isNaN(scanId) || scanId <= 0) {
    res.status(400).json({
      success: false,
      message: "Invalid scan ID",
    });
    return;
  }

  // Query scan record
  const [scans] = await pool.execute<ScanRow[]>(
    "SELECT id, user_id, message_text, verdict, matched_patterns, created_at FROM scans WHERE id = ?",
    [scanId]
  );

  if (scans.length === 0) {
    res.status(404).json({
      success: false,
      message: "Scan record not found",
    });
    return;
  }

  const scan = scans[0];

  // Security Ownership Check:
  // A user must NEVER be able to view another user's scan!
  if (scan.user_id !== req.user!.id && req.user!.role !== "admin") {
    res.status(403).json({
      success: false,
      message: "Forbidden. You do not have permission to view this scan record.",
    });
    return;
  }

  // Parse the stored JSON details safely
  let parsedDetails = null;
  try {
    parsedDetails = JSON.parse(scan.matched_patterns);
  } catch (err) {
    parsedDetails = scan.matched_patterns;
  }

  res.status(200).json({
    success: true,
    message: "Scan details retrieved successfully",
    data: {
      id: scan.id,
      userId: scan.user_id,
      messageText: scan.message_text,
      verdict: scan.verdict,
      details: parsedDetails,
      createdAt: scan.created_at,
    },
  });
};

// ============================================================
// 4. DELETE SCAN — Logged-in User
// ============================================================
// DELETE /api/scans/:id
// Requires: authenticate middleware
// ============================================================
export const deleteScan = async (
  req: Request,
  res: Response
): Promise<void> => {
  // Validate scan ID
  const scanId = parseInt(req.params.id as string, 10);
  if (isNaN(scanId) || scanId <= 0) {
    res.status(400).json({
      success: false,
      message: "Invalid scan ID",
    });
    return;
  }

  // Check if scan exists
  const [scans] = await pool.execute<ScanRow[]>(
    "SELECT id, user_id FROM scans WHERE id = ?",
    [scanId]
  );

  if (scans.length === 0) {
    res.status(404).json({
      success: false,
      message: "Scan record not found",
    });
    return;
  }

  const scan = scans[0];

  // Security Ownership Check:
  // A user must NEVER be able to delete another user's scan!
  if (scan.user_id !== req.user!.id && req.user!.role !== "admin") {
    res.status(403).json({
      success: false,
      message: "Forbidden. You do not have permission to delete this scan record.",
    });
    return;
  }

  // Delete the scan
  await pool.execute("DELETE FROM scans WHERE id = ?", [scanId]);

  res.status(200).json({
    success: true,
    message: "Scan record deleted successfully",
  });
};

// ============================================================
// 5. GET ALL PLATFORM SCANS — Admin only
// ============================================================
// GET /api/scans/all
// Requires: authenticate, authorize("admin")
// ============================================================
export const getAllPlatformScans = async (
  _req: Request,
  res: Response
): Promise<void> => {
  const [scans] = await pool.execute<RowDataPacket[]>(
    `SELECT s.id, s.user_id, u.name AS user_name, u.email AS user_email, 
            s.message_text, s.verdict, s.created_at 
     FROM scans s 
     LEFT JOIN users u ON s.user_id = u.id 
     ORDER BY s.created_at DESC`
  );

  res.status(200).json({
    success: true,
    message: "All platform scans retrieved successfully",
    data: scans,
  });
};

