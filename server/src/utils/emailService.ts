// ============================================================
// emailService.ts — SMTP Email Notification Service
// ============================================================
// Uses Nodemailer to send a simple, plain-text welcome email
// upon successful user registration.
// Configured via environment variables in server/.env:
//   - SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS, EMAIL_FROM
//
// Key Design Guarantees:
//   1. Plain Text Only: No HTML or complex mail layouts.
//   2. Fault-Tolerant: Catches all errors and logs them on the server.
//      Never crashes registration or leaks SMTP errors to clients.
//   3. Duplicate Prevention: User is already inserted in MySQL.
//      Registration succeeds (201 Created) even if SMTP fails.
//   4. Config-Aware: Safely skips if SMTP credentials are not set.
// ============================================================

import nodemailer from "nodemailer";
import type { Transporter } from "nodemailer";
import { env } from "../config/env.js";

// Result interface returned by email operations
export interface EmailSendResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

/**
 * Checks whether SMTP credentials have been configured in .env
 */
export const isSmtpConfigured = (): boolean => {
  return Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS);
};

/**
 * Creates and returns a Nodemailer transporter instance based on .env config.
 */
const createTransporter = (): Transporter => {
  return nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE, // true for 465, false for 587
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    },
    connectionTimeout: 10000, // 10s connection timeout
    greetingTimeout: 5000,    // 5s greeting timeout
    socketTimeout: 10000,     // 10s socket timeout
  });
};

/**
 * Sends a simple, plain-text welcome email to the registered user.
 *
 * @param toEmail The recipient's email address
 * @param name The recipient's display name
 * @returns EmailSendResult with success status and details
 */
export const sendWelcomeEmail = async (
  toEmail: string,
  name: string
): Promise<EmailSendResult> => {
  // Check if SMTP is configured in .env
  if (!isSmtpConfigured()) {
    console.log(
      `[Email Service] SMTP configuration missing in .env. Skipping welcome email to <${toEmail}>.`
    );
    return {
      success: false,
      error: "SMTP_NOT_CONFIGURED",
    };
  }

  try {
    const transporter = createTransporter();
    const fromAddress = env.EMAIL_FROM || `"ScamSense" <${env.SMTP_USER}>`;

    // Simple plain text message — no HTML
    const simpleText = `Hello ${name},

Welcome to ScamSense! You are registered.

Your account has been successfully created. You can now log in to analyze suspicious messages and learn cybersecurity tips.

The ScamSense Team
`;

    const info = await transporter.sendMail({
      from: fromAddress,
      to: toEmail,
      subject: "Welcome to ScamSense",
      text: simpleText,
    });

    console.log(
      `[Email Service] Welcome email successfully sent to <${toEmail}> (Message ID: ${info.messageId})`
    );

    return {
      success: true,
      messageId: info.messageId,
    };
  } catch (error: unknown) {
    // Safely catch any SMTP/network error so registration is never broken
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(
      `[Email Service Error] Failed to send welcome email to <${toEmail}>:`,
      errorMessage
    );

    return {
      success: false,
      error: errorMessage,
    };
  }
};
