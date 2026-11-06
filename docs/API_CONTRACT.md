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
| `POST` | `/api/quizzes/:id/attempts` | Protected | `user`, `admin` | Submit answers, receive score & feedback |
| `POST` | `/api/quizzes/:id/submit` | Protected | `user`, `admin` | Alias for submission |
| `GET` | `/api/quizzes/attempts/my` | Protected | `user`, `admin` | Get own past quiz attempts |
| `GET` | `/api/quiz-attempts` | Protected | `user`, `admin` | Alias for own quiz attempts |

> **Anti-Cheat Note:** `GET /api/quizzes/:id` never delivers `is_correct` flags or explanations to clients prior to submission. Scoring and validation are strictly performed server-side.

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

## 5. Scam Analysis (Planned for Phase 4)

### POST /api/analyze

Public endpoint. Authenticated scans are saved to personal history; guest scans are not saved.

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
  "analysisStatus": "COMPLETE",
  "riskScore": 65,
  "verdict": "SUSPICIOUS",
  "findings": []
}
```

---

## 6. Scan History (Planned for Phase 4)

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/scans` | Get own scan history |
| GET | `/api/scans/:id` | Get scan details |
| DELETE | `/api/scans/:id` | Delete own scan |

---

## 7. Contact (Planned for Phase 3)

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/contact` | Submit contact message |

---

## 8. General API Rules

- Use appropriate HTTP status codes (200, 201, 400, 401, 403, 404, 409, 500).
- Validate all incoming data on the backend using Zod.
- Return consistent JSON responses: `{ success: boolean, message: string, data?: any }`.
- Never expose passwords or session secrets.
- Verify ownership and enforce role permissions in Express middleware.
