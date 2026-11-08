# ScamSense — API Contract

## 1. Base URL

Local backend: `http://localhost:5000`

API prefix: `/api`

All request and response bodies use JSON unless otherwise specified.

---

## 2. Authentication

| Method | Endpoint | Protection | Allowed Roles | Description |
|---|---|---|---|---|
| `POST` | `/api/auth/register` | Public | Guest | Register new user account |
| `POST` | `/api/auth/login` | Public | Guest / All | Login & receive `httpOnly` JWT cookie |
| `POST` | `/api/auth/logout` | Public | Logged-in | Clear JWT session cookie |
| `GET` | `/api/auth/me` | Protected | `user`, `admin` | Get current user profile and role |

Roles:
- `user` (Regular student/visitor)
- `admin` (Content Manager / Platform Administrator)

> **Security Note:** Default pre-seeded admin credentials are `admin@scamsense.com` / `Admin@123`. All hardcoded fallback checks have been removed; passwords are authenticated strictly via `bcrypt.compare` against the MySQL `users` table. The default admin password MUST be changed before deploying to any public or production environment.

---

## 3. Educational Articles

| Method | Endpoint | Protection | Allowed Roles | Description |
|---|---|---|---|---|
| `GET` | `/api/articles` | Public | All | List articles (optional `?category=` and `?search=`) |
| `GET` | `/api/articles/:id` | Public | All | Get full article details |
| `POST` | `/api/articles` | Protected | `admin` | Create new article |
| `PUT` | `/api/articles/:id` | Protected | `admin` | Update article |
| `DELETE` | `/api/articles/:id` | Protected | `admin` | Delete article |

---

## 4. Quizzes & Interactive Learning

### User / Public Endpoints
| Method | Endpoint | Protection | Allowed Roles | Description |
|---|---|---|---|---|
| `GET` | `/api/quizzes` | Public | All | List all active quizzes with question count |
| `GET` | `/api/quizzes/:id` | Public | All | Get quiz questions & choices (correct answers hidden) |
| `POST` | `/api/quizzes/:id/attempts` | Optional Auth | All | Submit answers, receive score & feedback (guest graded on the fly; logged-in attempts saved to DB) |
| `POST` | `/api/quizzes/:id/submit` | Optional Auth | All | Alias for submission |
| `GET` | `/api/quizzes/attempts/my` | Protected | `user`, `admin` | Get own past quiz attempts |
| `GET` | `/api/quiz-attempts` | Protected | `user`, `admin` | Alias for own quiz attempts |

> **Anti-Cheat Note:** `GET /api/quizzes/:id` never delivers `is_correct` flags or explanations to clients prior to submission. Scoring and validation are strictly performed server-side. Additionally, questions must have exactly one option marked as correct (`is_correct: true`).

### Admin / Content Manager Endpoints
| Method | Endpoint | Protection | Allowed Roles | Description |
|---|---|---|---|---|
| `GET` | `/api/quizzes/:id/admin` | Protected | `admin` | Get quiz with `is_correct` flags for editing |
| `POST` | `/api/quizzes` | Protected | `admin` | Create a new quiz topic |
| `PUT` | `/api/quizzes/:id` | Protected | `admin` | Update quiz title, description, category |
| `DELETE` | `/api/quizzes/:id` | Protected | `admin` | Delete quiz (cascades to questions & options) |
| `POST` | `/api/quizzes/:id/questions` | Protected | `admin` | Add question with choices |
| `PUT` | `/api/quizzes/questions/:qid` | Protected | `admin` | Update question text, explanation, choices |
| `DELETE` | `/api/quizzes/questions/:qid` | Protected | `admin` | Delete question |

---

## 5. Scam Analysis Engine

### POST /api/analyze

Public endpoint with `optionalAuthenticate`. Guest scans are analyzed on the fly (not saved); authenticated user scans are automatically saved to their personal scan history.

Request:
```json
{
  "text": "Suspicious message goes here"
}
```

Response:
```json
{
  "success": true,
  "message": "Analysis completed successfully",
  "scanId": 1,
  "data": {
    "verdict": "SUSPICIOUS",
    "regexFindings": [
      {
        "patternName": "Urgent Account / Service Threat",
        "matchedText": "account is suspended",
        "explanation": "Scammers create artificial urgency or panic so you click links or call numbers without thinking."
      }
    ],
    "extractedUrls": ["http://sbi-kyc-update.xyz"],
    "googleSafeBrowsing": {
      "status": "NOT_CONFIGURED",
      "hasUnsafeUrl": false,
      "urlsChecked": [
        {
          "url": "http://sbi-kyc-update.xyz",
          "isThreat": null
        }
      ],
      "message": "Google Safe Browsing API key is not configured in server/.env."
    },
    "note": "One or more common scam patterns were detected in this message. Exercise extreme caution.",
    "disclaimer": "SAFE indicates that no known scam indicators were detected; it is not a guarantee that the message is genuine."
  }
}
```

Verdicts:
- `HIGH_RISK`: Google Safe Browsing confirms an unsafe URL.
- `SUSPICIOUS`: One or more predefined regex patterns match.
- `UNVERIFIED`: URLs are present but Google checking was unavailable or not configured.
- `SAFE`: No suspicious patterns are detected and URL checking is either not required or completed without a known threat.

> **Disclaimer:** `SAFE` means no known indicators were detected, not a guarantee that the message is genuine.

---

## 6. Scan History

| Method | Endpoint | Protection | Allowed Roles | Purpose |
|---|---|---|---|---|
| `GET` | `/api/scans` | Protected | `user`, `admin` | Get own scan history |
| `GET` | `/api/scans/:id` | Protected | `user`, `admin` | Get full scan details by ID |
| `DELETE` | `/api/scans/:id` | Protected | `user`, `admin` | Delete own scan record |

---

## 7. Contact Us Module

| Method | Endpoint | Protection | Allowed Roles | Description |
|---|---|---|---|---|
| `POST` | `/api/contact` | Public | All | Submit contact inquiry or fraud report |
| `GET` | `/api/contact` | Protected | `admin` | View all inquiries (supports `?search=`) |
| `GET` | `/api/contact/:id` | Protected | `admin` | View single inquiry details |
| `DELETE` | `/api/contact/:id` | Protected | `admin` | Delete inquiry |

> **Design Note:** The legacy `status` column and `PATCH /:id/status` route were removed to create a clean, beginner-friendly CRUD workflow (submit, view, search, delete) tailored for student project evaluation.

---

## 8. General API Rules

- Use appropriate HTTP status codes (200, 201, 400, 401, 403, 404, 409, 500).
- Validate all incoming data on the backend using Zod.
- Return consistent JSON responses: `{ success: boolean, message: string, data?: any }`.
- Never expose passwords or session secrets.
- Verify ownership and enforce role permissions in Express middleware.
- Configurable CORS via `CLIENT_URL` environment variable (defaults to `http://localhost:5173` if unset).
