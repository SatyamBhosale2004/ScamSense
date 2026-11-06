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
- **Platform Administrators (`admin`):** Access an administrative inbox to review reports, filter by status (`new`, `read`, `resolved`), search by keywords, and manage issue resolution.

```
┌─────────────────────────────────────────────────────────────────┐
│                      CONTACT US WORKFLOW                        │
└─────────────────────────────────────────────────────────────────┘

   VISITOR / USER                               ADMINISTRATOR
  (Public Access)                                (Role: "admin")
         │                                              │
         ▼                                              ▼
   Fills form on React:                          Reviews Admin Inbox:
   • Name                                        • GET /api/contact?status=new
   • Email                                       • Search by keyword
   • Subject                                            │
   • Message                                            ▼
         │                                       Inspects inquiry details:
         ▼                                       • GET /api/contact/:id
   POST /api/contact                                    │
         │                                              ▼
         ▼                                       Updates ticket progress:
   MySQL Database                                • PATCH /api/contact/:id/status
   (status: 'new') ────────────────────────────►   (status: 'read' / 'resolved')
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
  status     ENUM('new', 'read', 'resolved') NOT NULL DEFAULT 'new', -- admin workflow status
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP           -- submission timestamp
);
```

### Why use `ENUM('new', 'read', 'resolved')`?
- **Data Integrity:** Prevents invalid status strings from entering the database (e.g. typing `"done"` or `"closed"` when the application expects `"resolved"`).
- **Default State:** Any new contact message automatically begins in the `'new'` state without requiring manual assignment in the query.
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
  "INSERT INTO contact_messages (name, email, subject, message, status) VALUES (?, ?, ?, ?, 'new')",
  [name, email, subject, message]
);
```
- **Public Endpoint:** Doesn't require `authenticate` middleware, allowing anyone needing assistance to contact the platform.
- **Safe Insertion:** Parameterized placeholders (`?`) prevent SQL injection attacks.
- **Status `'new'`:** Hardcoded as initial state on insertion.

### C. `getAllContactMessages` (Admin Only)
```typescript
let query = "SELECT id, name, email, subject, message, status, created_at FROM contact_messages WHERE 1=1";
const params: (string | number)[] = [];

if (status) {
  query += " AND status = ?";
  params.push(status.toLowerCase().trim());
}

if (search) {
  query += " AND (name LIKE ? OR email LIKE ? OR subject LIKE ? OR message LIKE ?)";
  const wildcard = `%${search.trim()}%`;
  params.push(wildcard, wildcard, wildcard, wildcard);
}

query += " ORDER BY created_at DESC";
```
- **Dynamic Filtering:** Supports `?status=new` or keyword search across sender name, email, subject, and message content.
- **`ORDER BY created_at DESC`**: Newest inquiries are displayed first at the top of the admin dashboard.

### D. `updateMessageStatus` (Admin Only)
```typescript
const updateStatusSchema = z.object({
  status: z.enum(["new", "read", "resolved"]),
});
```
- Validates that the status update is strictly one of the three allowable states.
- Updates the row in MySQL and returns the updated object.

---

## 4. Routes & Access Control Breakdown

File: `server/src/routes/contactRoutes.ts`

| Method | Endpoint | Protection | Description |
|---|---|---|---|
| `POST` | `/api/contact` | Public | Submit a new contact message |
| `GET` | `/api/contact` | `authenticate`, `authorize("admin")` | List inquiries (filter & search) |
| `GET` | `/api/contact/:id` | `authenticate`, `authorize("admin")` | Inspect single inquiry |
| `PATCH` | `/api/contact/:id/status` | `authenticate`, `authorize("admin")` | Update status (`read`/`resolved`) |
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

### Q2: What is the difference between PUT and PATCH in your API?
**Answer:** "We use `PUT` for updating complete records (like editing an entire article's title, category, and content in Phase 2). We use `PATCH` for partial state updates (like updating only the `status` of a contact message from `'new'` to `'read'` or `'resolved'`)."

### Q3: How do you prevent SQL injection when searching messages?
**Answer:** "We use parameterized queries through MySQL2's connection pool. When constructing search conditions with `LIKE ?`, the wildcard string (`%keyword%`) is passed inside the parameters array. MySQL handles it purely as literal data, preventing any SQL command execution."

