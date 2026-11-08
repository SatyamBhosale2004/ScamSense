# ScamSense — Learn Contact Us (Phase 3: Public Inquiries & Admin Review)

This document provides a line-by-line educational explanation of the **Contact Us Module** implemented in Phase 3 of ScamSense. It is structured to help Satyam understand how the code works, reproduce it easily from a blank file, and answer CDAC examination/viva questions.

---

## Table of Contents

1. [The Big Picture — Contact Inquiries Workflow](#1-the-big-picture)
2. [Database Schema (`contact_messages`)](#2-database-schema)
3. [Controller Breakdown — Line-by-Line](#3-controller-breakdown)
4. [Routes & Access Control Breakdown](#4-routes--access-control)
5. [Security & Spam Prevention Considerations](#5-security--spam-prevention)
6. [Viva & Project Defense Questions](#6-viva--project-defense-questions)

---

## 1. The Big Picture

A key CDAC project requirement is enabling two-way communication between users and platform administrators:
- **Public Visitors / Students:** Can report suspicious phone numbers, lottery emails, fake job offers, or submit questions. No login is forced so victims can reach out immediately.
- **Platform Administrators (`admin`):** Access an administrative inbox to review reports, search by keywords, view full details, and delete resolved inquiries.

```
┌─────────────────────────────────────────────────────────────────┐
│                      CONTACT US WORKFLOW                        │
└─────────────────────────────────────────────────────────────────┘

   VISITOR / USER                               ADMINISTRATOR
  (Public Access)                                (Role: "admin")
         │                                              │
         ▼                                              ▼
   Fills form on React:                          Reviews Admin Inbox:
   • Name                                        • GET /api/contact
   • Email                                       • Search by keyword (?search=...)
   • Subject                                            │
   • Message                                            ▼
         │                                       Inspects inquiry details:
         ▼                                       • GET /api/contact/:id
   POST /api/contact                                    │
         │                                              ▼
         ▼                                       Deletes handled inquiry:
   MySQL Database ─────────────────────────────► • DELETE /api/contact/:id
```

---

## 2. Database Schema

File: `db/schema.sql`

```sql
CREATE TABLE IF NOT EXISTS contact_messages (
  id         INT AUTO_INCREMENT PRIMARY KEY,               -- unique message ID
  name       VARCHAR(50)  NOT NULL,                        -- sender's name (2-50 chars)
  email      VARCHAR(100) NOT NULL,                        -- sender's contact email
  subject    VARCHAR(150) NOT NULL,                        -- subject of inquiry (3-150 chars)
  message    TEXT NOT NULL,                                -- detailed message body
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP           -- submission timestamp
);
```

> **Note on Schema Evolution:**  
> The schema was intentionally streamlined to drop the legacy `status` column (`ALTER TABLE contact_messages DROP COLUMN status;`). In the redesigned admin panel, inquiries are displayed directly with full search and instant delete capability, avoiding unnecessary ticket-state dropdown overhead for a student-level portal.

- **Data Integrity:** Parameterized queries and strict Zod bounds ensure valid names, emails, and lengths.
- **Audit Timestamp:** `created_at` records the exact moment the incident or inquiry was logged.

---

## 3. Controller Breakdown

File: `server/src/controllers/contactController.ts`

### A. Input Validation (`submitContactSchema`)
```typescript
const submitContactSchema = z.object({
  name: z.string().min(2).max(50).trim(),
  email: z.string().email().trim().toLowerCase(),
  subject: z.string().min(3).max(150).trim(),
  message: z.string().min(10).max(2000).trim(),
});
```
- **`.trim()`**: Removes leading/trailing spaces. If someone enters `"   "`, it is reduced to `""`, failing the `.min()` check.
- **`.max(2000)` on message**: Prevents Denial-of-Service (DoS) attacks where an attacker posts megabytes of text to exhaust database memory.
- **`.toLowerCase()` on email**: Standardizes email storage for consistency.

### B. `submitContactMessage` (Public)
```typescript
const [insertResult] = await pool.execute<ResultSetHeader>(
  "INSERT INTO contact_messages (name, email, subject, message) VALUES (?, ?, ?, ?)",
  [name, email, subject, message]
);
```
- **Public Endpoint:** Doesn't require `authenticate` middleware, allowing anyone needing assistance to contact the platform.
- **Safe Insertion:** Parameterized placeholders (`?`) prevent SQL injection attacks.

### C. `getAllContactMessages` (Admin Only)
```typescript
let query = "SELECT id, name, email, subject, message, created_at FROM contact_messages WHERE 1=1";
const params: string[] = [];

if (search) {
  query += " AND (name LIKE ? OR email LIKE ? OR subject LIKE ? OR message LIKE ?)";
  const wildcard = `%${search.trim()}%`;
  params.push(wildcard, wildcard, wildcard, wildcard);
}

query += " ORDER BY created_at DESC";
```
- **Dynamic Search:** Supports keyword search across sender name, email, subject, and message content.
- **`ORDER BY created_at DESC`**: Newest inquiries are displayed first at the top of the admin dashboard.

### D. `getContactMessageById` & `deleteContactMessage` (Admin Only)
- Fetches full details for a single inquiry.
- Allows admins to delete handled messages cleanly.

---

## 4. Routes & Access Control Breakdown

File: `server/src/routes/contactRoutes.ts`

| Method | Endpoint | Protection | Description |
|---|---|---|---|
| `POST` | `/api/contact` | Public | Submit a new contact message |
| `GET` | `/api/contact` | `authenticate`, `authorize("admin")` | List inquiries (supports `?search=`) |
| `GET` | `/api/contact/:id` | `authenticate`, `authorize("admin")` | Inspect single inquiry |
| `DELETE` | `/api/contact/:id` | `authenticate`, `authorize("admin")` | Remove inquiry |

### Why use `PATCH` instead of `PUT` for status updates?
- In REST API design:
  - **`PUT`** means "replace the entire resource".
  - **`PATCH`** means "modify a specific field of the resource" (in this case, updating only the `status` field while preserving `name`, `email`, `subject`, `message`, and `created_at`).

---

## 5. Security & Spam Prevention Considerations

1. **Payload Size Limit:**
   In `app.ts`, `express.json({ limit: "20kb" })` protects against huge malicious request bodies.
2. **Strict Zod Length Bounds:**
   Caps the message length at 2000 characters and name at 50 characters.
3. **Role-Based Protection:**
   The admin endpoints are guarded by `authenticate` and `authorize("admin")`. A regular user trying to read inquiries gets `403 Forbidden`.

---

## 6. Viva & Project Defense Questions

### Q1: Why is the contact submission endpoint public, while listing is protected?
**Answer:** "The submission endpoint must be accessible to any visitor or victim seeking guidance on a potential scam without requiring them to register an account first. However, reading submitted messages contains private user details and fraud reports, so viewing and managing messages is strictly restricted to authenticated Administrators using our RBAC middleware."

### Q2: What is the difference between PUT and DELETE in your Contact and Content APIs?
**Answer:** "We use `PUT` for idempotently updating existing resources (like updating quiz metadata or an article's title and content in Phase 2). We use `DELETE` to cleanly remove resources (such as removing a resolved contact inquiry or a test quiz) while foreign key cascade constraints handle child records in MySQL."

### Q3: How do you prevent SQL injection when searching messages?
**Answer:** "We use parameterized queries through MySQL2's connection pool. When constructing search conditions with `LIKE ?`, the wildcard string (`%keyword%`) is passed inside the parameters array. MySQL handles it purely as literal data, preventing any SQL command execution."

---

## 7. Frontend Integration (`ContactPage.tsx`)

File: `client/src/pages/ContactPage.tsx`

### Architecture & Data Flow

```
User types in React Form
       │ (Controlled Component via useState)
       ▼
Clicks "Send Message"
       │
Frontend Validation (Length checks, email format)
       │
POST /api/contact via native fetch()
       │ (Forwarded via Vite proxy to Express on port 5000)
       ▼
MySQL INSERT into `contact_messages`
       │
Response: 201 Created
       ▼
React clears inputs & displays Alert (severity="success")
```

### Critical Concept: The Dark Mode Text Visibility Issue & Solution

**The Problem:**
In Material UI, when a theme is configured with `palette.mode = "dark"`, the global text color defaults to `#FFFFFF`. When a `<TextField>` is styled with a white background (`backgroundColor: "#FFFFFF"`), typing into the field produces **white text on a white background**, making user input invisible unless highlighted.

**The Solution (`lightInputStyles`):**
```tsx
const lightInputStyles = {
  "& .MuiOutlinedInput-root": {
    backgroundColor: "#FFFFFF",
    borderRadius: "8px",
    color: "#000000",
  },
  "& .MuiInputBase-input": {
    color: "#000000 !important",             // Forces typed text to pure black
    WebkitTextFillColor: "#000000 !important", // Fixes browser autocomplete text color
    fontSize: "1rem",
  },
  "& .MuiInputBase-input::placeholder": {
    color: "#6B7280 !important",              // Visible muted gray placeholder
    opacity: 1,
  },
  "& .MuiInputLabel-root": {
    color: "#4B5563 !important",              // Visible dark gray label
  },
  "& .MuiInputLabel-root.Mui-focused": {
    color: "#000000 !important",              // Focused label is bold black
  },
};
```

### Viva Question: Controlled Components in React
**Q: How does form handling work in your Contact page?**
**Answer:** "We use React controlled components. The form fields (`name`, `email`, `subject`, `message`) are bound to state variables managed by `useState`. Every keystroke triggers `onChange`, updating the state. When `onSubmit` fires, `e.preventDefault()` prevents a default browser page reload, validates the data, and sends a JSON payload to the backend via `fetch`."


