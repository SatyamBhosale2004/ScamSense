# ScamSense — Project Guide

## What Is This Project?

ScamSense is a cybersecurity awareness platform. Users can:
- **Analyze suspicious messages** using regex pattern matching to detect scams
- **Take quizzes** about phishing, UPI fraud, and online safety
- **Read articles** about cybersecurity topics

Two roles: **User** (regular users) and **Admin** (manages quiz questions and articles).

---

## Folder Structure

```
ScamSense/
│
├── client/                    ← React frontend (Vite + TypeScript + Tailwind)
│   ├── src/                   ← Frontend source code
│   ├── package.json           ← Frontend dependencies
│   └── vite.config.ts         ← Vite dev server config
│
├── server/                    ← Node.js/Express backend
│   ├── src/                   ← Backend source code (explained below)
│   ├── .env                   ← YOUR environment variables (not in git!)
│   ├── .env.example           ← Template — copy to .env and fill in
│   ├── package.json           ← Backend dependencies
│   └── tsconfig.json          ← TypeScript compiler config
│
├── db/
│   └── schema.sql             ← MySQL database schema & seed data (run this first!)
│
├── docs/                      ← Documentation and guides
│   ├── PROJECT_GUIDE.md       ← This file
│   ├── LEARN_AUTH.md          ← Line-by-line explanation of auth code
│   ├── LEARN_CONTENT_MANAGER.md ← Line-by-line explanation of articles & quiz engine
│   ├── API_CONTRACT.md        ← API endpoint specifications
│   └── DESIGN_SYSTEM.md       ← UI color palette and fonts
│
├── samples/                   ← Sample data files
│   └── labelled_messages.json ← Sample scam/safe messages for testing
│
├── projectHandover.md         ← Roadmap and development state
├── .gitignore                 ← Files git should ignore
└── README.md                  ← Project overview
```

### Server Source Code Structure

```
server/src/
│
├── config/                    ← Configuration files
│   ├── env.ts                 ← Validates .env using Zod — ensures all required
│   │                             environment variables exist before server starts
│   └── db.ts                  ← Creates MySQL connection pool — all DB queries
│                                 go through this pool
│
├── controllers/               ← Business logic — "what happens when a request arrives"
│   ├── authController.ts      ← Handles register, login, logout, getMe
│   ├── articleController.ts   ← Handles full CRUD for educational articles
│   └── quizController.ts      ← Handles quizzes, questions, anti-cheat & grading
│
├── middleware/                ← Functions that run BEFORE controllers
│   └── authMiddleware.ts      ← authenticate: checks JWT token
│                                 authorize: checks user role (RBAC)
│
├── routes/                    ← URL → Controller mapping
│   ├── authRoutes.ts          ← Maps /api/auth routes
│   ├── articleRoutes.ts       ← Maps /api/articles routes
│   └── quizRoutes.ts          ← Maps /api/quizzes routes
│
├── app.ts                     ← Creates the Express app, mounts middleware and routes
└── server.ts                  ← Starts the HTTP server on a port
```

### Why This Structure?

| Concept | File | Why Separate? |
|---------|------|---------------|
| Config | `config/` | Keep all settings in one place — easy to change |
| Routes | `routes/` | URL mapping is separate from logic — easy to see all endpoints |
| Controllers | `controllers/` | Business logic is isolated — easy to test and modify |
| Middleware | `middleware/` | Reusable checks (auth, roles) — used across multiple routes |
| App setup | `app.ts` | Configures Express — separate from starting the server |
| Server start | `server.ts` | Just starts listening — clean separation |

---

## How to Set Up and Run

### Prerequisites

1. **Node.js** (v18 or higher) — [nodejs.org](https://nodejs.org)
2. **MySQL** (v8 or higher) — [dev.mysql.com/downloads](https://dev.mysql.com/downloads/mysql/)

### Step 1: Set Up the Database

Open MySQL terminal or MySQL Workbench and run:

```sql
-- Run the schema file
source d:/Thinkpad/satyam_d/cdac/wpt/project/ScamSense-Reference/db/schema.sql;
```

Or copy-paste the entire contents of `db/schema.sql` into MySQL Workbench and click the Execute (Lightning bolt) icon.

This creates and seeds:
- Database `scamsense_db`
- Table `users` + Default admin account (`admin@scamsense.com` / `Admin@123`)
- Table `articles` + 3 pre-seeded educational articles (Phishing, UPI, Social Engineering)
- Table `quizzes` + 2 pre-seeded quizzes (Phishing Awareness, UPI Banking Security)
- Table `questions` + realistic questions with explanations
- Table `question_options` + multiple choices with `is_correct` flags
- Table `quiz_attempts` + tracks user scores and percentage

### Step 2: Configure Environment Variables

```bash
cd server

# Copy the example env file (if not already done)
copy .env.example .env    # Windows
# cp .env.example .env    # Linux/Mac
```

Edit `server/.env` and ensure your MySQL password is set:

```env
NODE_ENV=development
PORT=5000
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_mysql_password_here
DB_NAME=scamsense_db
JWT_SECRET=scamsense-super-secret-key-change-in-production-2024
JWT_EXPIRES_IN=1d
```

### Step 3: Install Dependencies and Run

```bash
# In the server directory:
npm install

# Start development server (auto-reloads on file changes)
npm run dev
```

You should see:
```
ScamSense API running at http://localhost:5000
```

---

## How to Test the Auth API (Phase 1)

Use **Postman**, **Thunder Client** (VS Code extension), or your browser.

### Test 1: Health Check
```
GET http://localhost:5000/api/health
```
Expected: `200`
```json
{ "success": true, "message": "ScamSense API is running" }
```

### Test 2: Register a Regular User
```
POST http://localhost:5000/api/auth/register
Content-Type: application/json

{
  "name": "Satyam",
  "email": "satyam@example.com",
  "password": "Test@123"
}
```
Expected: `201` — `"Account created successfully. Please log in."`

### Test 3: Login as User
```
POST http://localhost:5000/api/auth/login
Content-Type: application/json

{
  "email": "satyam@example.com",
  "password": "Test@123"
}
```
Expected: `200` — Returns user info (`role: "user"`) + sets an `httpOnly` cookie named `token`.
> **Note:** Postman and Thunder Client store this cookie automatically and send it on subsequent requests.

### Test 4: Get Current User (Protected Route)
```
GET http://localhost:5000/api/auth/me
```
Expected: `200` — Returns your profile. (If logged out: `401 Unauthorized`).

### Test 5: Logout
```
POST http://localhost:5000/api/auth/logout
```
Expected: `200` — `"Logged out successfully"` + clears cookie.

### Test 6: Login as Admin
```
POST http://localhost:5000/api/auth/login
Content-Type: application/json

{
  "email": "admin@scamsense.com",
  "password": "Admin@123"
}
```
Expected: `200` — Response data shows `"role": "admin"`. Keep this session active for testing Admin features!

### Test 7: Validation Error Handling
```
POST http://localhost:5000/api/auth/register
Content-Type: application/json

{
  "name": "A",
  "email": "not-an-email",
  "password": "weak"
}
```
Expected: `400` — Returns clean Zod error: `"Name must be at least 2 characters"`.

---

## How to Test Phase 2: Content Manager (Articles & Quizzes)

> **Pro-Tip on Cookies in Testing:**
> Endpoints marked **(Admin Only)** require you to have logged in as `admin@scamsense.com` (Test 6) so your client sends the admin JWT cookie.
> Endpoints marked **(User Only)** require you to have logged in as a normal user like `satyam@example.com` (Test 3).

---

### Part A: Testing Articles (Public & Admin CRUD)

#### Test 8: Get All Articles (Public)
You can test this directly in your web browser or Postman!
```
GET http://localhost:5000/api/articles
```
Expected: `200 OK`
```json
{
  "success": true,
  "message": "Articles retrieved successfully",
  "data": [
    {
      "id": 1,
      "title": "How to Spot Phishing Emails and Malicious Links",
      "content": "...",
      "category": "phishing",
      "author_id": 1,
      "author_name": "Admin"
    },
    ...
  ]
}
```
Notice: The response joins the `users` table to display `author_name: "Admin"` rather than just an ID!

#### Test 9: Filter Articles by Category and Search Keyword (Public)
Test category filtering:
```
GET http://localhost:5000/api/articles?category=upi
```
Expected: Returns only articles in the `upi` category.

Test keyword search across title and content:
```
GET http://localhost:5000/api/articles?search=phishing
```
Expected: Returns articles mentioning "phishing".

#### Test 10: Get a Single Article by ID (Public)
```
GET http://localhost:5000/api/articles/1
```
Expected: `200 OK` — Full article details.
Try testing an invalid ID:
```
GET http://localhost:5000/api/articles/9999
```
Expected: `404 Not Found` — `{"success": false, "message": "Article not found"}`.

#### Test 11: Create a New Article (Admin Only)
Ensure you are logged in as Admin (`admin@scamsense.com`).
```
POST http://localhost:5000/api/articles
Content-Type: application/json

{
  "title": "Work-From-Home Job Offer Scams",
  "content": "Scammers send WhatsApp messages promising Rs 5000 daily for liking YouTube videos. Never pay an upfront deposit for any job offer.",
  "category": "social_media"
}
```
Expected: `201 Created`
```json
{
  "success": true,
  "message": "Article created successfully",
  "data": {
    "id": 4,
    "title": "Work-From-Home Job Offer Scams",
    "category": "social_media",
    "authorId": 1
  }
}
```

#### Test 12: RBAC Security Test — Try Creating as Non-Admin (Security Check)
Log in as a regular user (`satyam@example.com`) or clear your cookies, then try:
```
POST http://localhost:5000/api/articles
Content-Type: application/json

{ "title": "Hacker Post", "content": "Test content", "category": "general" }
```
Expected:
- If not logged in: `401 Unauthorized` (`"Not authenticated. Please log in first."`)
- If logged in as regular user: `403 Forbidden` (`"Forbidden. You do not have permission to access this resource."`)
*This confirms your Role-Based Access Control (RBAC) works!*

#### Test 13: Update an Article (Admin Only)
Ensure Admin is logged in.
```
PUT http://localhost:5000/api/articles/4
Content-Type: application/json

{
  "title": "Work-From-Home Telegram & YouTube Job Scams [UPDATED]"
}
```
Expected: `200 OK` — Returns updated article with the new title.

#### Test 14: Delete an Article (Admin Only)
Ensure Admin is logged in.
```
DELETE http://localhost:5000/api/articles/4
```
Expected: `200 OK` — `{"success": true, "message": "Article deleted successfully"}`.

---

### Part B: Testing the Quiz Engine & Anti-Cheat System

#### Test 15: List All Quizzes (Public)
```
GET http://localhost:5000/api/quizzes
```
Expected: `200 OK`
```json
{
  "success": true,
  "message": "Quizzes retrieved successfully",
  "data": [
    {
      "id": 1,
      "title": "Phishing & Fake Link Awareness",
      "description": "Test your ability to identify suspicious emails...",
      "category": "phishing",
      "question_count": 3
    },
    {
      "id": 2,
      "title": "UPI & Online Banking Security",
      "description": "Learn the golden rules of UPI safety...",
      "category": "upi",
      "question_count": 2
    }
  ]
}
```
Notice: Each quiz shows its `question_count` calculated by SQL `COUNT()`!

#### Test 16: Get Quiz for Playing (Anti-Cheat Security Verification!)
```
GET http://localhost:5000/api/quizzes/1
```
Expected: `200 OK`
```json
{
  "success": true,
  "data": {
    "id": 1,
    "title": "Phishing & Fake Link Awareness",
    "questions": [
      {
        "id": 1,
        "question_text": "You receive an email claiming: 'Your HDFC netbanking account is suspended. Click here to update KYC immediately.' What is the safest course of action?",
        "options": [
          { "id": 1, "option_text": "Click the link immediately to prevent account suspension" },
          { "id": 2, "option_text": "Ignore the email link and check directly via your official netbanking portal or app" },
          { "id": 3, "option_text": "Reply to the email with your account number and customer ID" },
          { "id": 4, "option_text": "Forward the email to all your colleagues to see if they got it" }
        ]
      }
    ]
  }
}
```
> **CRITICAL SECURITY CHECK:**
> Look closely at the response above! Notice that:
> 1. `is_correct` is **NOT present** in any option!
> 2. `explanation` is **NOT present** in the questions!
> A student inspecting browser DevTools cannot cheat because the correct answers stay strictly on the server.

#### Test 17: Submit Answers & Server-Side Grading (Logged-in User)
Log in as your normal user (`satyam@example.com` via Test 3) so your cookie is set, then submit your answers:
```
POST http://localhost:5000/api/quizzes/1/attempts
Content-Type: application/json

{
  "answers": [
    { "questionId": 1, "selectedOptionId": 2 },
    { "questionId": 2, "selectedOptionId": 6 },
    { "questionId": 3, "selectedOptionId": 9 }
  ]
}
```
*(Notice: Q1 option 2 is correct, Q2 option 6 is correct, Q3 option 9 is WRONG — correct is 10)*.

Expected: `200 OK`
```json
{
  "success": true,
  "message": "Quiz submitted and evaluated successfully",
  "data": {
    "attemptId": 1,
    "score": 2,
    "totalQuestions": 3,
    "percentage": 67,
    "passed": true,
    "feedback": [
      {
        "questionId": 1,
        "questionText": "...",
        "explanation": "Never click links in urgent KYC warning emails...",
        "selectedOptionId": 2,
        "correctOptionId": 2,
        "isCorrect": true
      },
      {
        "questionId": 3,
        "questionText": "...",
        "explanation": "Lottery scams exploit greed and urgency...",
        "selectedOptionId": 9,
        "correctOptionId": 10,
        "isCorrect": false
      }
    ]
  }
}
```
Notice: Only AFTER submitting does the server disclose which options were correct and reveal the educational explanations!

#### Test 18: View My Quiz History (Logged-in User)
```
GET http://localhost:5000/api/quizzes/attempts/my
```
*(You can also use `GET http://localhost:5000/api/quiz-attempts`)*

Expected: `200 OK`
```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "quiz_id": 1,
      "quiz_title": "Phishing & Fake Link Awareness",
      "quiz_category": "phishing",
      "score": 2,
      "total_questions": 3,
      "percentage": 67,
      "created_at": "..."
    }
  ]
}
```

#### Test 19: Get Quiz as Admin (Content Manager View)
Log in as Admin (`admin@scamsense.com`), then call:
```
GET http://localhost:5000/api/quizzes/1/admin
```
Expected: `200 OK`
In this Admin-only endpoint, each option **includes `is_correct: true/false`** and questions **include `explanation`**. This allows the Admin Management Dashboard to show which radio button is marked correct for editing!

#### Test 20: Admin Creates a New Quiz
Ensure Admin is logged in:
```
POST http://localhost:5000/api/quizzes
Content-Type: application/json

{
  "title": "Password & 2FA Security Quiz",
  "description": "Test your knowledge of strong passwords, password managers, and multi-factor authentication.",
  "category": "passwords"
}
```
Expected: `201 Created` with new `quizId` (e.g., `id: 3`).

#### Test 21: Admin Adds a Question with Options
Ensure Admin is logged in (use the `quizId` from Test 20, e.g., 3):
```
POST http://localhost:5000/api/quizzes/3/questions
Content-Type: application/json

{
  "question_text": "Which of the following is considered the strongest password practice?",
  "explanation": "A long passphrase combining 4 or more random words is both easy to remember and exponentially harder for brute-force attacks to crack.",
  "options": [
    { "option_text": "Using your pet's name followed by 123", "is_correct": false },
    { "option_text": "A passphrase made of four random unrelated words with spaces or symbols", "is_correct": true },
    { "option_text": "Writing the password on a sticky note under your keyboard", "is_correct": false },
    { "option_text": "Using the same complex password on all your accounts", "is_correct": false }
  ]
}
```
Expected: `201 Created` — `"Question and options added successfully"`.

#### Test 22: Admin Deletes a Quiz (Cascade Delete Verification)
Ensure Admin is logged in:
```
DELETE http://localhost:5000/api/quizzes/3
```
Expected: `200 OK` — `"Quiz and all its associated questions deleted successfully"`.
Because our database uses `ON DELETE CASCADE`, MySQL automatically cleans up all questions and options inside quiz 3 without leaving orphan records.

---

## Git Workflow (Working in Branches)

### Daily Workflow

```bash
# 1. Check which branch you're on
git branch

# 2. Check what files changed
git status

# 3. Add your changes
git add .

# 4. Commit with a clear message
git commit -m "feat: complete Phase 2 content manager - quiz and articles CRUD"

# 5. Push to your branch
git push origin your-branch-name
```

---

## Build Phases

| Phase | What to Build | Status |
|-------|---------------|--------|
| **1. AUTH** | Register, Login, Logout, JWT, RBAC | ✅ Done |
| **2. Content Manager** | Admin CRUD for Quiz questions + Articles + Anti-cheat grading | ✅ Done |
| **3. Contact Us** | Contact form submission + admin review status | ⏳ Next |
| **4. Analyze Regex** | Message analysis with regex patterns + risk score | ⬜ Pending |
| **5. Frontend Static** | Responsive Navbar, Footer, Home page, About Us | ⬜ Pending |
| **6. Frontend Dynamic** | Auth Context, Login/Register UI, Quiz UI, Admin Dashboard | ⬜ Pending |

---

## Complete API Endpoints Summary

### Auth (Phase 1 ✅)
| Method | Endpoint | Auth? | Role | Description |
|---|---|---|---|---|
| POST | `/api/auth/register` | No | Guest | Register regular account |
| POST | `/api/auth/login` | No | All | Login & receive JWT cookie |
| POST | `/api/auth/logout` | No | All | Clear session cookie |
| GET | `/api/auth/me` | Yes | user, admin | Get current logged-in profile |

### Articles (Phase 2 ✅)
| Method | Endpoint | Auth? | Role | Description |
|---|---|---|---|---|
| GET | `/api/articles` | No | All | List articles (`?category=` / `?search=`) |
| GET | `/api/articles/:id` | No | All | Read single article |
| POST | `/api/articles` | Yes | admin | Create article |
| PUT | `/api/articles/:id` | Yes | admin | Update article |
| DELETE | `/api/articles/:id` | Yes | admin | Delete article |

### Quizzes (Phase 2 ✅)
| Method | Endpoint | Auth? | Role | Description |
|---|---|---|---|---|
| GET | `/api/quizzes` | No | All | List quizzes with question count |
| GET | `/api/quizzes/:id` | No | All | Get quiz questions (answers hidden) |
| POST | `/api/quizzes/:id/attempts` | Yes | user, admin | Submit answers & get score |
| GET | `/api/quizzes/attempts/my` | Yes | user, admin | View own past attempts |
| GET | `/api/quizzes/:id/admin` | Yes | admin | View quiz with answers for editing |
| POST | `/api/quizzes` | Yes | admin | Create new quiz |
| PUT | `/api/quizzes/:id` | Yes | admin | Update quiz details |
| DELETE | `/api/quizzes/:id` | Yes | admin | Delete quiz (cascade deletes questions) |
| POST | `/api/quizzes/:id/questions` | Yes | admin | Add question with choices |
| PUT | `/api/quizzes/questions/:qid` | Yes | admin | Update question & choices |
| DELETE | `/api/quizzes/questions/:qid` | Yes | admin | Delete question |

---

## What to Say in Presentation & Viva

### 1. Architecture
> "We use a 3-tier architecture: React frontend, Express.js API server, and MySQL database. The client and server are decoupled; all communication happens over RESTful JSON APIs using standard HTTP verbs."

### 2. Auth & RBAC
> "We implemented JWT authentication stored inside httpOnly cookies with SameSite lax protection to prevent both XSS and CSRF. Our RBAC middleware (authenticate + authorize('admin')) guards sensitive administration endpoints."

### 3. Anti-Cheat Security in Quizzes
> "When a student takes a quiz via GET /api/quizzes/:id, the backend explicitly omits is_correct and explanation fields. The grading is computed server-side when the student posts their selected option IDs to /api/quizzes/:id/attempts. This prevents students from extracting correct answers using browser Developer Tools."

### 4. Database Integrity
> "All database tables are normalized in 3NF. Relationships use ON DELETE CASCADE so that deleting a parent quiz or question cleans up all dependent records without leaving orphan rows in the database."
