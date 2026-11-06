// ============================================================
// regexAnalyzer.ts — Simple Regex Pattern Matching for Scams
// ============================================================
// This file checks messages against 5 common scam patterns:
//   1. OTP / UPI PIN / Password requests
//   2. Urgent account blocking or KYC suspension threats
//   3. Fake lottery, cash prizes, or lucky draw claims
//   4. Job offers asking for registration fees or security deposits
//   5. UPI scams claiming you need to scan a QR code or enter a PIN to receive money
//
// Designed to be simple, readable, and easy to explain in a viva!
// ============================================================

// ---- Structure of a matched pattern finding ----
export interface PatternFinding {
  patternName: string; // which scam category was detected
  matchedText: string; // the actual phrase from the message
  explanation: string; // simple reason why this is suspicious
}

// ---- Structure of a single regex rule ----
interface SimpleScamRule {
  name: string;
  pattern: RegExp;
  explanation: string;
  // If the message contains this exception phrase, we skip the rule (prevents false alarms)
  exceptionPattern?: RegExp;
}

// ============================================================
// The 5 Predefined Scam Rules
// ============================================================
const SCAM_RULES: SimpleScamRule[] = [
  // Rule 1: Requesting OTP, UPI PIN, CVV, or passwords
  {
    name: "Credential / OTP Request",
    pattern: /\b(?:share|send|enter|give|verify|provide)\s+(?:your\s+|this\s+)?(?:otp|one[-\s]time[-\s]password|upi\s*pin|cvv|atm\s*pin|password)\b/i,
    explanation: "Legitimate organizations and banks will NEVER ask you to share your OTP, UPI PIN, or passwords.",
    // Exception: If message says "Never share your OTP" or "Do not share this OTP", do NOT flag it!
    exceptionPattern: /\b(?:never|do\s+not|don't)\s+(?:share|give|disclose)\s+(?:your\s+|this\s+)?(?:otp|pin|password|cvv)\b/i,
  },

  // Rule 2: Urgent threats to block account, suspend service, or disconnect electricity
  {
    name: "Urgent Account / Service Threat",
    pattern: /\b(?:account|service|electricity|power|sim|card)\s+(?:is|will\s+be)?\s*(?:blocked|suspended|deactivated|disconnected|terminated|closed)\b|\b(?:update\s+kyc\s+immediately|action\s+required\s+within\s+\d+\s+hours?)\b/i,
    explanation: "Scammers create artificial urgency or panic so you click links or call numbers without thinking.",
  },

  // Rule 3: Fake lotteries, lucky draws, or cash rewards
  {
    name: "Fake Lottery / Prize Claim",
    pattern: /\b(?:won|winner|lottery|lucky\s*draw|kbc|cash\s*prize|claim\s*(?:rs\.?|inr|₹)?\s*\d+)\b/i,
    explanation: "Unsolicited lottery and prize messages are designed to lure victims into paying advance fees or sharing personal data.",
  },

  // Rule 4: Suspicious job offers with upfront fees or unrealistic daily earnings
  {
    name: "Job Offer / Upfront Fee Scam",
    pattern: /\b(?:earn\s*(?:rs\.?|inr|₹)?\s*\d+\s*(?:daily|per\s*day)|part[-\s]*time\s*job\s*(?:liking|rating)|registration\s*fee|security\s*deposit\s*required)\b/i,
    explanation: "Genuine employers never demand an upfront registration fee or security deposit to start working.",
  },

  // Rule 5: UPI scam claiming you need to scan a QR code or enter a PIN to receive money
  {
    name: "UPI QR / PIN Misconception",
    pattern: /\b(?:scan\s*(?:this)?\s*qr(?:\s*code)?\s*to\s*(?:receive|get)|enter\s*(?:upi)?\s*pin\s*to\s*(?:receive|get)\s*(?:money|payment))\b/i,
    explanation: "Entering your UPI PIN always DEBITS money from your account. You NEVER need to enter a PIN or scan a QR to receive funds.",
  },
];

// ============================================================
// checkRegexPatterns — Main function to scan a message
// ============================================================
// Returns an array of matched patterns
// ============================================================
export const checkRegexPatterns = (text: string): PatternFinding[] => {
  const findings: PatternFinding[] = [];

  for (const rule of SCAM_RULES) {
    const match = text.match(rule.pattern);

    // If pattern matched
    if (match) {
      // Check if this message has a legitimate safety exception
      if (rule.exceptionPattern && rule.exceptionPattern.test(text)) {
        // Skip flagging because the message is actually warning NOT to share OTP
        continue;
      }

      // Add to findings
      findings.push({
        patternName: rule.name,
        matchedText: match[0],
        explanation: rule.explanation,
      });
    }
  }

  return findings;
};
