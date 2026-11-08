# ScamSense — Ishika's Workload, Code Walkthrough & Defense Guide

---

## 1. Files to be Coded and Committed by Ishika

Below is the complete inventory of files assigned to my workload. I am responsible for coding, testing, and committing the **Interactive Quiz Engine** and the **Educational Articles Knowledge Base** across the database, backend, and frontend:

### Database & Relational Schema
- `db/schema.sql` (Tables: `quizzes`, `questions`, `question_options`, `quiz_attempts`, `articles`, foreign keys with `ON DELETE CASCADE`, seed quizzes, questions, and articles)

### Backend Server (`server/src/`)
- **Quizzes Module:**
  - `server/src/controllers/quizController.ts` (All quiz business logic, anti-cheat query, MySQL transactions, server-side grading)
  - `server/src/routes/quizRoutes.ts` (Public vs admin quiz route definitions)
- **Articles Module:**
  - `server/src/controllers/articleController.ts` (Full CRUD, category filtering, keyword search)
  - `server/src/routes/articleRoutes.ts` (Public list/view vs admin create/edit/delete routes)
- **Automated Verification:**
  - `server/test-phase2.ps1` (Automated API test script verifying articles and quizzes)

### Frontend Client (`client/src/`)
- **Quizzes Feature Page:**
  - `client/src/pages/QuizzesPage.tsx` (Quiz cards list, inline question player, answer validation, score review, retake)
- **Articles Feature Page:**
  - `client/src/pages/ArticlesPage.tsx` (Category tabs, 2-column Pearl White cards, scrollable article body, "MORE" button)
- **Admin Management Tabs:**
  - `client/src/pages/admin/AdminDashboard.tsx` (Tab 2: Quiz Management + Create Quiz Dialog + Add Question Dialog; Tab 3: Articles Management + Create Article Dialog + Edit Article Dialog)

---

## 2. In-Depth Line-by-Line & Function-by-Function Code Breakdown

---

### A. Database Relational Architecture (`db/schema.sql`)

```sql
-- 1. Quizzes Topic Table
CREATE TABLE IF NOT EXISTS quizzes (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  title       VARCHAR(150) NOT NULL,
  description TEXT,
  category    VARCHAR(50)  DEFAULT 'general',
  created_at  TIMESTAMP    DEFAULT CURRENT_TIMESTAMP
);

-- 2. Quiz Questions Table (Child of quizzes)
CREATE TABLE IF NOT EXISTS questions (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  quiz_id       INT NOT NULL,
  question_text TEXT NOT NULL,
  explanation   TEXT,
  FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE
);

-- 3. Question Options Table (Child of questions)
CREATE TABLE IF NOT EXISTS question_options (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  question_id INT NOT NULL,
  option_text VARCHAR(255) NOT NULL,
  is_correct  BOOLEAN      NOT NULL DEFAULT FALSE,
  FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE
);

-- 4. User Quiz Attempts Table
CREATE TABLE IF NOT EXISTS quiz_attempts (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  user_id         INT NULL,
  quiz_id         INT NOT NULL,
  score           INT NOT NULL,
  total_questions INT NOT NULL,
  percentage      DECIMAL(5,2) NOT NULL,
  attempted_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 5. Educational Articles Table
CREATE TABLE IF NOT EXISTS articles (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  title      VARCHAR(150) NOT NULL,
  content    TEXT NOT NULL,
  category   VARCHAR(50)  DEFAULT 'general',
  created_at TIMESTAMP    DEFAULT CURRENT_TIMESTAMP
);
```

- **Cascade Delete (`ON DELETE CASCADE`):** If an administrator deletes a row in `quizzes`, MySQL automatically removes all child rows in `questions`, `question_options`, and `quiz_attempts` in a single atomic transaction without leaving orphan records.

---

### B. Quiz Backend Engine (`server/src/controllers/quizController.ts`)

#### 1. Input Validation Schemas
- `quizSchema`: Validates `title` (3–150 chars), `description` (optional, max 500 chars), and `category` (default `'general'`).
- `optionSchema`: Validates `option_text` (1–255 chars) and `is_correct` (boolean).
- `addQuestionSchema` & `updateQuestionSchema`:
  ```typescript
  options: z.array(optionSchema).min(2).max(6).refine(
    (opts) => opts.filter((opt) => opt.is_correct === true).length === 1,
    "Exactly one option must be marked as correct (is_correct: true)"
  ),
  ```
  **Integrity Rule:** Requires between 2 and 6 choices, and guarantees that **exactly one option** is marked as the correct answer.

#### 2. Public Player Query with Anti-Cheat Protection (`getQuizById`)
- **Lines 130–180:**
  1. Fetches quiz by ID: `SELECT * FROM quizzes WHERE id = ?`.
  2. Fetches questions: `SELECT id, quiz_id, question_text FROM questions WHERE quiz_id = ?`.
  3. Fetches choices:
     ```typescript
     SELECT id, question_id, option_text 
     FROM question_options 
     WHERE question_id IN (...) 
     ORDER BY id ASC
     ```
  4. **Security Feature:** `is_correct` and `explanation` are explicitly excluded from the SQL `SELECT` list. Users cannot inspect the browser Network tab to find the answers before playing!

#### 3. Server-Side Grading Engine (`submitQuizAttempt`)
- **Lines 340–440:**
  1. Receives `{ answers: [{ questionId, selectedOptionId }, ...] }`.
  2. Queries the true correct answers from MySQL: `SELECT id, question_id, is_correct, option_text FROM question_options WHERE question_id IN (...)`.
  3. Evaluates answers on the server:
     ```typescript
     for (const q of questions) {
       const correctOpt = options.find((opt) => opt.question_id === q.id && Boolean(opt.is_correct));
       const userAnswer = answers.find((ans) => ans.questionId === q.id);
       const isCorrect = userAnswer && correctOpt && userAnswer.selectedOptionId === correctOpt.id;
       if (isCorrect) score += 1;
     }
     ```
  4. Computes percentage: `(score / totalQuestions) * 100`.
  5. If authenticated, saves the attempt into `quiz_attempts` table.
  6. Returns score, total, percentage, and feedback containing educational explanations.

#### 4. Transactional Question Management (`addQuestionToQuiz` & `updateQuestion`)
- **Lines 240–320:**
  Creating a question requires writing to both `questions` and `question_options`. We use a MySQL transaction:
  ```typescript
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [qResult] = await connection.execute<ResultSetHeader>(
      "INSERT INTO questions (quiz_id, question_text, explanation) VALUES (?, ?, ?)",
      [quizId, question_text, explanation]
    );
    const newQuestionId = qResult.insertId;

    for (const opt of options) {
      await connection.execute(
        "INSERT INTO question_options (question_id, option_text, is_correct) VALUES (?, ?, ?)",
        [newQuestionId, opt.option_text, opt.is_correct ? 1 : 0]
      );
    }

    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
  ```

#### 5. Additional Endpoints
- `getAllQuizzes(req, res)`: Delivers all quizzes with question counts (`COUNT(questions.id)`).
- `getQuizByIdAdmin(req, res)`: Admin-only view delivering `is_correct` flags for editing.
- `createQuiz(req, res)`, `updateQuiz(req, res)`, `deleteQuiz(req, res)`: Standard CRUD operations.
- `getUserQuizAttempts(req, res)`: Retrieves past attempts for the logged-in user.

---

### C. Articles Backend Engine (`server/src/controllers/articleController.ts`)

- **`getAllArticles(req, res)`**:
  - Dynamically builds SQL query:
    ```typescript
    let query = "SELECT id, title, content, category, created_at FROM articles WHERE 1=1";
    if (category && category !== "all") { query += " AND category = ?"; params.push(category); }
    if (search) { query += " AND (title LIKE ? OR content LIKE ?)"; params.push(`%${search}%`, `%${search}%`); }
    query += " ORDER BY created_at DESC";
    ```
- **`getArticleById(req, res)`**: Retrieves single article by ID.
- **`createArticle(req, res)`**: Validates input (`title` min 3 chars, `content` min 10 chars, `category`) and inserts into `articles`. Guarded by `authorize("admin")`.
- **`updateArticle(req, res)`**: Updates article title, content, or category by ID.
- **`deleteArticle(req, res)`**: Deletes article record by ID.

---

### D. Frontend Implementations

#### 1. `client/src/pages/QuizzesPage.tsx`
- **Initial Load (`useEffect`):** Calls `GET /api/quizzes` to load quiz cards.
- **Starting a Quiz:** Clicking a quiz card calls `GET /api/quizzes/:id` and opens the inline quiz player on the same page.
- **Step-by-Step Question Player:**
  - Displays current question (`Question X of Y`), question text, and radio buttons for options.
  - "Next" button advances through questions.
- **Pre-Submission Validation:**
  - Before sending answers to the server, validates that every single question has been answered:
    ```typescript
    const unanswered = quiz.questions.find((q) => !answers[q.id]);
    if (unanswered) { setSubmitError("Please answer all questions before submitting."); return; }
    ```
- **Evaluation & Retake:**
  - Displays score badge (e.g. `Score: 3/3 (100%)`).
  - Lists questions showing whether the user's choice was correct, the correct answer, and the educational explanation.
  - "Retake Quiz" button resets state and restarts question 1.

#### 2. `client/src/pages/ArticlesPage.tsx`
- **Category Filter Tabs:** Allows filtering articles by `All`, `Phishing`, `UPI`, `Social Media`.
- **2-Column Responsive Card Grid:**
  - Styled with Pearl White background (`#F2F4FE`) and high-contrast text.
  - Body container has `maxHeight: 360px` and `overflowY: "auto"`, keeping long articles easily readable without breaking page layout.
- **"MORE" Button:** Increases pagination count by 4 items.

#### 3. `client/src/pages/admin/AdminDashboard.tsx` (Quizzes & Articles Tabs)
- **Tab 2: Quiz Management:**
  - Lists all quizzes with title, category chip, and action buttons (`+ Question`, `Delete`).
  - "+ Create New Quiz" modal with title, category dropdown, and description.
  - "+ Question" modal with inputs for question text, explanation, and 4 choices with a radio button group to pick the single correct answer.
- **Tab 3: Articles Management:**
  - Lists all articles with title, category, and action buttons (`Edit`, `Delete`).
  - "+ Create New Article" modal and "Edit Article" modal with title, category dropdown, and full content textarea.

---

## 3. How to Set Up & Run My Module Locally

### Step 1: Configure Your Local Database
1. Open MySQL Workbench or MySQL CLI.
2. Run `db/schema.sql`. This creates all tables and inserts seed quizzes and articles.

### Step 2: Configure Environment Variables
1. In `server/`, copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Update your MySQL password:
   ```env
   DB_PASSWORD=your_actual_mysql_password
   ```

### Step 3: Start Application & Run Automated Tests
```bash
# Terminal 1: Start backend
cd server
npm install
npm run dev

# Terminal 2: Start frontend
cd client
npm install
npm run dev

# Terminal 3: Run Phase 2 Automated Tests
cd server
.\test-phase2.ps1
```

---

## 4. Key Viva Questions & Answers for Ishika

### Q1: How does your quiz engine prevent users from finding the correct answers in browser Developer Tools?
**Answer:**  
*"In our API design, the public player endpoint (`GET /api/quizzes/:id`) explicitly omits `is_correct` and `explanation` from the SQL query. The client receives only the question text and option texts/IDs. Scoring is computed 100% on the server when the user posts their selected option IDs to `POST /api/quizzes/:id/attempts`. This completely eliminates client-side cheating."*

### Q2: Why did you use database transactions when adding or updating questions?
**Answer:**  
*"A question consists of a parent record in `questions` and multiple child choices in `question_options`. If the server experienced an error after inserting the parent row but before inserting all choices, we would end up with corrupt, unplayable questions. By using `beginTransaction()`, `commit()`, and `rollback()`, the operation is atomic: either the question and all its choices are saved, or nothing is."*

### Q3: What happens when an administrator deletes a quiz?
**Answer:**  
*"Because foreign key constraints are configured with `ON DELETE CASCADE`, deleting a quiz row causes MySQL to automatically delete all related records in `questions`, `question_options`, and `quiz_attempts` without requiring multiple manual queries in JavaScript."*

### Q4: How do you enforce that a question has only one correct answer?
**Answer:**  
*"We use Zod's `.refine()` validator on the options array: `opts.filter(opt => opt.is_correct === true).length === 1`. If an administrator tries to save a question with zero or multiple correct options, Zod immediately rejects the request with a 400 Bad Request error before any database query runs."*
