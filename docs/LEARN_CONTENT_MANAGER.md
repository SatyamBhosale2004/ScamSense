# ScamSense — Learn Content Manager (Phase 2: Articles & Quiz Engine)

This document provides a line-by-line and conceptual explanation of the **Content Manager (Articles & Quiz Engine)** implemented in Phase 2 of ScamSense. It is tailored specifically for Satyam to understand how each piece works, reproduce it easily, and answer viva questions confidently.

---

## Table of Contents

1. [The Big Picture — Role of Content Management](#1-the-big-picture)
2. [Database Schema & Relationships (MySQL)](#2-database-schema--relationships)
3. [Anti-Cheat Architecture (Security in Quizzes)](#3-anti-cheat-architecture)
4. [Article Controller — Line-by-Line Breakdown](#4-article-controller-breakdown)
5. [Article Routes — Endpoint Mapping](#5-article-routes)
6. [Quiz Controller — Line-by-Line Breakdown](#6-quiz-controller-breakdown)
7. [Quiz Routes — Endpoint Mapping & Route Precedence](#7-quiz-routes)
8. [Connecting Everything in app.ts](#8-connecting-everything-in-appts)
9. [Viva & Project Defense Questions](#9-viva--project-defense-questions)

---

## 1. The Big Picture

In a cybersecurity awareness platform like **ScamSense**, having educational content (articles) and interactive assessments (quizzes) is central to user learning:

```
┌────────────────────────────────────────────────────────┐
│                        ACTORS                          │
└────────────────────────────────────────────────────────┘
            │                                 │
     (Role: "admin")                  (Role: "user" / Guest)
   CONTENT MANAGER / ADMIN               STUDENT / VISITOR
            │                                 │
            ▼                                 ▼
   ┌─────────────────┐               ┌─────────────────┐
   │ • Write Articles│               │ • Read Articles │
   │ • Edit Articles │               │ • Search/Filter │
   │ • Delete Article│               │   by Category   │
   │ • Create Quiz   │               │ • Take Quizzes  │
   │ • Add Questions │               │ • Submit Answers│
   │ • Inspect Marks │               │ • View Score    │
   └─────────────────┘               └─────────────────┘
```

### Access Control Rules:
- **Public (Guests & Users):** Can read articles, filter by category/keyword, view quiz titles, and take quizzes.
- **Authenticated Users (`role: "user"` or `"admin"`):** Can submit quiz answers, receive immediate graded feedback, and view their personal past quiz attempt scores.
- **Admins (`role: "admin"`):** Can perform full **C-R-U-D** (Create, Read, Update, Delete) on articles, quizzes, questions, and options.

---

## 2. Database Schema & Relationships

Five interconnected tables power Phase 2 in `db/schema.sql`:

```
┌─────────────────┐
│      users      │
│ ─────────────── │
│ id (PK)         │◄─────────┐
│ email           │          │
│ role            │          │ (author_id)
└─────────────────┘          │
         ▲                   │
         │ (user_id)         ├───────────────────────────┐
         │                   │                           │
┌─────────────────┐ ┌─────────────────┐         ┌─────────────────┐
│  quiz_attempts  │ │    articles     │         │     quizzes     │
│ ─────────────── │ │ ─────────────── │         │ ─────────────── │
│ id (PK)         │ │ id (PK)         │         │ id (PK)         │◄────────┐
│ user_id (FK)    │ │ title           │         │ title           │         │
│ quiz_id (FK)────┼─┼─ content         │         │ description     │         │ (quiz_id)
│ score           │ │ category        │         │ category        │         │
│ total_questions │ │ author_id (FK)──┘         └─────────────────┘         │
└─────────────────┘ └─────────────────┘                                     │
                                                                   ┌─────────────────┐
                                                                   │    questions    │
                                                                   │ ─────────────── │
                                                                   │ id (PK)         │◄─────┐
                                                                   │ quiz_id (FK)────┘      │
                                                                   │ question_text   │      │
                                                                   │ explanation     │      │
                                                                   └─────────────────┘      │
                                                                            ▲               │ (question_id)
                                                                            │               │
                                                                   ┌─────────────────┐      │
                                                                   │question_options │      │
                                                                   │ ─────────────── │      │
                                                                   │ id (PK)         │      │
                                                                   │ question_id (FK)├──────┘
                                                                   │ option_text     │
                                                                   │ is_correct (0/1)│
                                                                   └─────────────────┘
```

### Foreign Key Constraints (`ON DELETE CASCADE`):
1. **`articles.author_id -> users.id`**: If an author account is deleted, their articles are deleted.
2. **`questions.quiz_id -> quizzes.id`**: When an admin deletes a quiz, all questions and options inside it are wiped automatically by MySQL.
3. **`question_options.question_id -> questions.id`**: Deleting a question automatically purges its 4 choices.
4. **`quiz_attempts.quiz_id -> quizzes.id`** and **`quiz_attempts.user_id -> users.id`**: Cleans up history records if parent records are removed.

---

## 3. Anti-Cheat Architecture

A common security vulnerability in amateur student projects is returning `is_correct: true` or the `explanation` in the initial `GET /api/quizzes/:id` payload. A student or attacker could open Chrome DevTools (**F12 -> Network Tab**) and see all the correct answers before answering!

### ScamSense Anti-Cheat Design:

1. **When Taking Quiz (`GET /api/quizzes/:id`):**
   - We query `SELECT id, question_id, option_text FROM question_options`.
   - **`is_correct` is completely omitted** from the query.
   - **`explanation` is omitted** from the question query so hints aren't given away.
   - The user cannot cheat even if they inspect JavaScript variables or HTTP packets.

2. **When Submitting Answers (`POST /api/quizzes/:id/attempts`):**
   - The frontend sends only: `{ answers: [{ questionId: 1, selectedOptionId: 2 }] }`.
   - The **Node.js backend** fetches the true `is_correct` answers directly from MySQL.
   - The **server computes the score**.
   - The server stores the verified result in `quiz_attempts`.
   - Only AFTER grading does the server return `{ score, percentage, feedback: [..., explanation, correctOptionId] }`.

3. **Admin View (`GET /api/quizzes/:id/admin`):**
   - Only admins (verified by `authenticate + authorize("admin")`) receive `is_correct` and `explanation` so they can manage question banks.

---

## 4. Article Controller Breakdown

File: `server/src/controllers/articleController.ts`

### A. Input Validation (`createArticleSchema`)
```typescript
const createArticleSchema = z.object({
  title: z.string().min(3).max(150).trim(),
  content: z.string().min(10).trim(),
  category: z.string().min(2).max(50).trim().toLowerCase(),
});
```
- **Why `.trim()`?** Prevents users from submitting titles with only spaces (e.g. `"   "`).
- **Why `.toLowerCase()` on category?** Ensures categories like `"Phishing"` and `"phishing"` are grouped together uniformly.

### B. `getAllArticles`
```typescript
let query = `
  SELECT a.id, a.title, a.content, a.category, a.author_id, u.name AS author_name, a.created_at, a.updated_at
  FROM articles a
  JOIN users u ON a.author_id = u.id
  WHERE 1=1
`;
```
- **`WHERE 1=1`**: A SQL trick that allows dynamically concatenating `AND a.category = ?` or `AND (a.title LIKE ? ...)` without checking if a preceding `WHERE` clause exists.
- **`JOIN users u ON a.author_id = u.id`**: Grabs the author's real name (`Admin`) instead of displaying a raw foreign key `1`.
- **Parameterized values `[wildcard, wildcard]`**: Guarantees protection against SQL injection even when doing partial wildcard searches.

### C. `createArticle`
```typescript
const authorId = req.user!.id;
const [insertResult] = await pool.execute<ResultSetHeader>(
  "INSERT INTO articles (title, content, category, author_id) VALUES (?, ?, ?, ?)",
  [title, content, category, authorId]
);
```
- **`req.user!.id`**: Extracted directly from the verified JWT cookie via `authenticate` middleware. The client cannot forge or falsify who authored the article.
- **`insertResult.insertId`**: MySQL automatically returns the newly generated auto-increment primary key.

### D. `updateArticle` & `deleteArticle`
- Verifies the article exists first (returns `404 Not Found` if missing).
- Allows partial updates (updates only fields passed by the admin).

---

## 5. Article Routes

File: `server/src/routes/articleRoutes.ts`

| Method | Endpoint | Protection | Handler |
|---|---|---|---|
| `GET` | `/api/articles` | Public | `getAllArticles` |
| `GET` | `/api/articles/:id` | Public | `getArticleById` |
| `POST` | `/api/articles` | `authenticate`, `authorize("admin")` | `createArticle` |
| `PUT` | `/api/articles/:id` | `authenticate`, `authorize("admin")` | `updateArticle` |
| `DELETE` | `/api/articles/:id` | `authenticate`, `authorize("admin")` | `deleteArticle` |

---

## 6. Quiz Controller Breakdown

File: `server/src/controllers/quizController.ts`

### A. Add Question with Multiple Choice Options
```typescript
const addQuestionSchema = z.object({
  question_text: z.string().min(5).trim(),
  explanation: z.string().min(5).trim(),
  options: z.array(optionSchema).min(2).max(6).refine(
    (opts) => opts.some((opt) => opt.is_correct === true),
    "At least one option must be marked as correct (is_correct: true)"
  ),
});
```
- **`.refine(...)`**: A custom Zod rule ensuring an admin cannot create a broken question where all options are false.

### B. `getQuizById` (Anti-Cheat Query)
```typescript
const [options] = await pool.execute<OptionRow[]>(
  `SELECT id, question_id, option_text 
   FROM question_options 
   WHERE question_id IN (${placeholders}) 
   ORDER BY id ASC`,
  questionIds
);
```
- Notice that `is_correct` is **NOT** in the `SELECT` list.
- Only `id`, `question_id`, and `option_text` are delivered to the frontend.

### C. `submitQuizAttempt` (Server-Side Evaluation)
```typescript
for (const q of questions) {
  const correctOpt = options.find((opt) => opt.question_id === q.id && Boolean(opt.is_correct));
  const userAnswer = answers.find((ans) => ans.questionId === q.id);
  const selectedOptionId = userAnswer ? userAnswer.selectedOptionId : null;

  const isCorrect = selectedOptionId !== null && correctOpt !== undefined && selectedOptionId === correctOpt.id;
  if (isCorrect) score += 1;
}
```
1. Reads all correct answers from MySQL.
2. Compares user answers with the database truths.
3. Computes `score`, `totalQuestions`, and `percentage`.
4. Saves the verified attempt into `quiz_attempts` table.
5. Returns comprehensive educational feedback with explanations.

---

## 7. Quiz Routes & Route Precedence

File: `server/src/routes/quizRoutes.ts`

### Crucial Express Routing Lesson: Order of Routes Matters!

```typescript
// 1. MUST BE FIRST:
router.get("/attempts/my", authenticate, getUserQuizAttempts);

// 2. MUST COME AFTER:
router.get("/:id", getQuizById);
```

> **Why?**
> Express matches routes from top to bottom. If `/:id` was placed before `/attempts/my`, when a user requests `GET /api/quizzes/attempts/my`, Express would treat `"attempts"` as the `:id` parameter and try to execute `getQuizById("attempts")`! Placing specific literal paths (`/attempts/my`) before parameterized paths (`/:id`) resolves this ambiguity.

---

## 8. Connecting Everything in app.ts

In `server/src/app.ts`:
```typescript
// Articles module
app.use("/api/articles", articleRoutes);

// Quizzes module
app.use("/api/quizzes", quizRoutes);

// Convenience alias matching API contract
app.get("/api/quiz-attempts", authenticate, getUserQuizAttempts);
```

---

## 9. Viva & Project Defense Questions

### Q1: Why do you calculate the quiz score on the backend instead of the frontend?
**Answer:** "Calculating scores on the client side requires sending the correct answers to the browser. Any user could open Developer Tools (F12) or inspect the network payload to see the answers. Moving the grading logic to the backend guarantees academic integrity: the client sends only the chosen option IDs, and the server validates them against the database."

### Q2: How did you implement Role-Based Access Control (RBAC) for article management?
**Answer:** "We created an `authorize('admin')` middleware factory. Before an admin route handler runs, Express first executes `authenticate` (which decodes and verifies the JWT from our httpOnly cookie and sets `req.user`), followed by `authorize('admin')`. If `req.user.role !== 'admin'`, it immediately halts the request with HTTP `403 Forbidden`."

### Q3: What happens when an admin deletes a quiz? Do orphan questions stay in the database?
**Answer:** "No, we use `ON DELETE CASCADE` in MySQL foreign key constraints. When a record in `quizzes` is deleted, MySQL automatically deletes all corresponding rows in `questions`, `question_options`, and `quiz_attempts` in a single atomic transaction. This maintains referential integrity without orphan records."

### Q4: How do you protect against SQL injection in dynamic searches?
**Answer:** "We use MySQL2 connection pooling with parameterized queries (`?`). Even when performing wildcard searches (`LIKE ?`), the search string is passed in the parameters array (e.g. `['%phishing%']`). MySQL treats this value strictly as data, never as executable SQL code."

