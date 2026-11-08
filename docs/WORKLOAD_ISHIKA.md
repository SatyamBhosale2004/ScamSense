# ScamSense — Ishika's Technical Implementation & Project Defense Guide

---

## 1. Module Scope & Responsibilities

My module in ScamSense is the **Interactive Cybersecurity Quiz Engine**, spanning the database, backend REST API, anti-cheat grading architecture, and responsive React frontend:

1. **Relational Database Design:**
   - 4 interconnected tables in MySQL (`quizzes`, `questions`, `question_options`, `quiz_attempts`).
   - Foreign key constraints with `ON DELETE CASCADE` to prevent orphan records.
2. **Backend API & Anti-Cheat Protection:**
   - Public quiz listing (`GET /api/quizzes`).
   - Player endpoint (`GET /api/quizzes/:id`) with anti-cheat protection: answers (`is_correct`) and `explanation` are completely omitted from the query.
   - Admin quiz endpoint (`GET /api/quizzes/:id/admin`) delivering correct answer flags strictly to authenticated administrators.
   - Server-side grading engine (`POST /api/quizzes/:id/attempts`) evaluating submissions against database truths and recording attempt history.
   - User attempt history (`GET /api/quizzes/attempts/my`).
3. **Database Transactions:**
   - Atomic question creation and updates using MySQL transactions (`beginTransaction`, `commit`, `rollback`) ensuring questions and choices are saved together without partial failures.
4. **Validation Rules:**
   - Strict Zod schema enforcing that every question must have **between 2 and 6 options**, with **exactly one option** marked as correct (`is_correct: true`).
5. **Frontend Player & UI Experience:**
   - Interactive player (`QuizzesPage.tsx`) allowing users to take quizzes inline without page reloads.
   - Pre-submission validation preventing empty submissions or dummy IDs.
   - Post-quiz review screen showing score percentage, question-by-question breakdown with educational explanations, and a "Retake Quiz" button.
6. **Admin Quiz Management:**
   - Quiz Management tab in the Admin Control Panel (`AdminDashboard.tsx`) with full CRUD (+ Create Quiz dialog, + Add Question dialog with radio button selector for the correct answer, and Delete Quiz).

---

## 2. Inventory of Assigned Files

### Database
- `db/schema.sql` (Tables: `quizzes`, `questions`, `question_options`, `quiz_attempts`)

### Backend Server (`server/src/`)
- `controllers/quizController.ts` (All quiz business logic, anti-cheat, transactions, grading)
- `routes/quizRoutes.ts` (API route definitions and role middleware mapping)

### Frontend Client (`client/src/`)
- `pages/QuizzesPage.tsx` (Quiz cards listing, inline question runner, feedback, retake)
- `pages/admin/AdminDashboard.tsx` (Quizzes Management tab, Create Quiz modal, Add Question modal)

### Automated Test Suite
- `server/test-phase2.ps1` (Automated verification for quizzes, anti-cheat, admin access, grading)

---

## 3. How to Set Up & Run My Module Locally

### Step 1: Configure Your Local Database
1. Open MySQL Workbench or MySQL CLI.
2. Run the script `db/schema.sql`. This creates the `scamsense_db` database, all quiz tables, and inserts sample cybersecurity quizzes (Phishing, UPI Safety).

### Step 2: Configure Environment Variables
1. Navigate to the `server/` directory.
2. If `server/.env` does not exist, copy `.env.example`:
   ```bash
   cp .env.example .env
   ```
3. Open `server/.env` and update your MySQL password:
   ```env
   DB_HOST=localhost
   DB_PORT=3306
   DB_USER=root
   DB_PASSWORD=your_actual_mysql_password
   DB_NAME=scamsense_db
   ```
4. Do NOT commit your `.env` file to Git (it is already in `.gitignore`).

### Step 3: Install & Start
```bash
# Terminal 1: Backend
cd server
npm install
npm run dev

# Terminal 2: Frontend
cd client
npm install
npm run dev
```

### Step 4: Run the Automated Verification Script
In a new PowerShell window:
```powershell
cd server
.\test-phase2.ps1
```
This script tests health check, public quiz listing, anti-cheat response, admin quiz editing view, user quiz submission, and user attempt history.

---

## 4. Deep-Dive: Code Implementation & Internal Workings

### A. Database Relational Architecture
```
┌──────────────────┐       1 : N       ┌────────────────────┐
│     quizzes      │──────────────────►│     questions      │
├──────────────────┤                   ├────────────────────┤
│ id (PK)          │                   │ id (PK)            │
│ title            │                   │ quiz_id (FK)       │
│ description      │                   │ question_text      │
│ category         │                   │ explanation        │
└──────────────────┘                   └────────────────────┘
         │                                       │
         │ 1 : N                                 │ 1 : N
         ▼                                       ▼
┌──────────────────┐                   ┌────────────────────┐
│  quiz_attempts   │                   │  question_options  │
├──────────────────┤                   ├────────────────────┤
│ id (PK)          │                   │ id (PK)            │
│ user_id (FK)     │                   │ question_id (FK)   │
│ quiz_id (FK)     │                   │ option_text        │
│ score            │                   │ is_correct (0 / 1) │
│ total_questions  │                   └────────────────────┘
│ percentage       │
└──────────────────┘
```

**Referential Integrity with Cascade Delete:**  
All foreign keys specify `ON DELETE CASCADE`. When an admin deletes a quiz record:
```sql
DELETE FROM quizzes WHERE id = 3;
```
MySQL automatically purges all corresponding rows in `questions`, `question_options`, and `quiz_attempts` atomically, maintaining database integrity without orphaned rows.

---

### B. Anti-Cheat Security Architecture
In standard student implementations, developers often send `is_correct: true` or the `explanation` directly in the initial quiz payload. A user could open Chrome DevTools (**F12 $\rightarrow$ Network Tab**) and read all correct answers before taking the quiz.

**ScamSense Anti-Cheat Implementation (`quizController.ts`):**
1. **Public Endpoint (`GET /api/quizzes/:id`):**
   ```typescript
   // Query ONLY delivers public-safe fields:
   const [options] = await pool.execute<OptionRow[]>(
     `SELECT id, question_id, option_text 
      FROM question_options 
      WHERE question_id IN (${placeholders}) 
      ORDER BY id ASC`,
     questionIds
   );
   ```
   Notice that `is_correct` and `explanation` are strictly excluded from the SQL `SELECT` statement.
2. **Admin Endpoint (`GET /api/quizzes/:id/admin`):**
   Protected by `authenticate + authorize("admin")`. Only verified administrators receive `is_correct` and `explanation` to edit question banks.

---

### C. Server-Side Grading Engine (`submitQuizAttempt`)
1. User answers are sent via `POST /api/quizzes/:id/attempts`:
   ```json
   {
     "answers": [
       { "questionId": 1, "selectedOptionId": 3 },
       { "questionId": 2, "selectedOptionId": 7 }
     ]
   }
   ```
2. The controller queries the true answers directly from MySQL:
   ```typescript
   const [options] = await pool.execute<OptionRow[]>(
     `SELECT id, question_id, is_correct, option_text FROM question_options WHERE question_id IN (...)`
   );
   ```
3. Compares user answers with the database truths:
   ```typescript
   for (const q of questions) {
     const correctOpt = options.find((opt) => opt.question_id === q.id && Boolean(opt.is_correct));
     const userAnswer = answers.find((ans) => ans.questionId === q.id);
     const isCorrect = userAnswer && correctOpt && userAnswer.selectedOptionId === correctOpt.id;
     if (isCorrect) score += 1;
   }
   ```
4. Calculates `score`, `totalQuestions`, `percentage`, and saves the attempt to `quiz_attempts`.
5. Returns a comprehensive educational report containing full feedback and explanations.

---

### D. Transactional Question Creation
In `addQuestionToQuiz()`, inserting a question requires creating the parent question row and multiple child choice rows in `question_options`. If an error occurs halfway through, child options could be orphaned.

We use **MySQL Transactions**:
```typescript
const connection = await pool.getConnection();
try {
  await connection.beginTransaction();

  // 1. Insert question
  const [qResult] = await connection.execute<ResultSetHeader>(
    "INSERT INTO questions (quiz_id, question_text, explanation) VALUES (?, ?, ?)",
    [quizId, question_text, explanation]
  );
  const newQuestionId = qResult.insertId;

  // 2. Insert choices
  for (const opt of options) {
    await connection.execute(
      "INSERT INTO question_options (question_id, option_text, is_correct) VALUES (?, ?, ?)",
      [newQuestionId, opt.option_text, opt.is_correct ? 1 : 0]
    );
  }

  // 3. Commit changes atomically
  await connection.commit();
} catch (error) {
  // If anything fails, undo all changes
  await connection.rollback();
  throw error;
} finally {
  connection.release();
}
```

---

### E. Zod Validation Rule (Exactly One Correct Answer)
```typescript
const addQuestionSchema = z.object({
  question_text: z.string().min(1, "Question text cannot be empty").trim(),
  explanation: z.string().trim().optional(),
  options: z.array(optionSchema).min(2).max(6).refine(
    (opts) => opts.filter((opt) => opt.is_correct === true).length === 1,
    "Exactly one option must be marked as correct (is_correct: true)"
  ),
});
```
This guarantees an admin cannot accidentally create a question with zero correct answers or multiple correct answers.

---

## 5. Mock Viva & Project Defense Questions

### Q1: How do you prevent users from cheating on quizzes?
**Answer:**  
*"In our API, `GET /api/quizzes/:id` omits the `is_correct` boolean and `explanation` text from the SQL query. The client receives only the question text, option text, and option IDs. Scoring is computed 100% server-side when the student posts their selected option IDs to `POST /api/quizzes/:id/attempts`. This prevents anyone from extracting correct answers using browser Developer Tools."*

### Q2: Why did you use MySQL transactions when adding questions?
**Answer:**  
*"Creating a question is a multi-step operation: first inserting the parent row in `questions`, then inserting each choice into `question_options`. If the server crashed or encountered a constraint violation midway, we could end up with an orphaned question with zero or missing options. By using `beginTransaction()`, `commit()`, and `rollback()`, the operation is completely atomic—either all records are saved, or none are."*

### Q3: What happens when an administrator deletes a quiz?
**Answer:**  
*"Because all child foreign keys are defined with `ON DELETE CASCADE`, deleting a row in the `quizzes` table causes MySQL to automatically delete all related rows in `questions`, `question_options`, and `quiz_attempts` in a single atomic transaction. No manual multi-table cleanup is required in JavaScript."*

### Q4: How do you validate that an admin question has a correct option?
**Answer:**  
*"We use Zod's `.refine()` method on the options array: `opts.filter(opt => opt.is_correct === true).length === 1`. This validates that exactly one choice is marked as correct. If zero or multiple choices are marked correct, Zod rejects the request with a 400 Bad Request before database execution."*
