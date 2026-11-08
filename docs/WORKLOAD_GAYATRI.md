# ScamSense — Gayatri's Workload, Code Walkthrough & Defense Guide

---

## 1. Files to be Coded and Committed by Gayatri

Below is the complete inventory of files assigned to my workload. I am responsible for coding, testing, and committing the **Static About Us Experience**, the **Full-Stack Contact Us System**, and the **QA Test Datasets & Verification Scripts**:

### Database & Relational Schema
- `db/schema.sql` (Table: `contact_messages`, schema constraints, and sample inquiry seed data)

### Backend Server (`server/src/`)
- **Contact Module:**
  - `server/src/controllers/contactController.ts` (Public submission, admin retrieval, search query, single inspection, deletion)
  - `server/src/routes/contactRoutes.ts` (Public vs admin role-guarded contact endpoint mappings)
- **Automated Verification:**
  - `server/test-phase3.ps1` (Automated PowerShell test script verifying the contact module)

### Frontend Client (`client/src/`)
- **About Us Feature Page:**
  - `client/src/pages/AboutPage.tsx` (Wireframe-accurate About Us page with "Our Goal" and 3 horizontal Material UI cards)
- **Contact Us Feature Page:**
  - `client/src/pages/ContactPage.tsx` (Controlled public inquiry form, validation, feedback alerts)
- **Admin Management Tab:**
  - `client/src/pages/admin/AdminDashboard.tsx` (Tab 0: Contact Inquiries table, live search filter, single-click deletion)

### QA Test Datasets
- `samples/labelled_messages.json` (Curated test dataset of scam patterns and legitimate bank alert messages)

---

## 2. In-Depth Line-by-Line & Function-by-Function Code Breakdown

---

### A. Database Schema (`db/schema.sql`)

```sql
CREATE TABLE IF NOT EXISTS contact_messages (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  name       VARCHAR(50)  NOT NULL,
  email      VARCHAR(100) NOT NULL,
  subject    VARCHAR(150) NOT NULL,
  message    TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

- **Line 55 (`id`):** Auto-incrementing primary key uniquely identifying each submitted inquiry.
- **Lines 56–58 (`name`, `email`, `subject`):** Strict length-bound `VARCHAR` columns ensuring sender details are captured without database truncation.
- **Line 59 (`message`):** `TEXT` column storing detailed incident descriptions or student queries.
- **Line 60 (`created_at`):** Automatically logs the submission timestamp (`DEFAULT CURRENT_TIMESTAMP`), allowing the newest inquiries to be sorted to the top.

---

### B. Contact Backend Engine (`server/src/controllers/contactController.ts`)

#### 1. Input Validation (`submitContactSchema`)
- **Lines 20–35:**
  ```typescript
  const submitContactSchema = z.object({
    name: z.string().min(2, "Name must be at least 2 characters").max(50).trim(),
    email: z.string().email("Please provide a valid email address").trim().toLowerCase(),
    subject: z.string().min(3, "Subject must be at least 3 characters").max(150).trim(),
    message: z.string().min(10, "Message must be at least 10 characters").max(2000).trim(),
  });
  ```
  - **`.trim()`**: Removes leading and trailing spaces so users cannot submit empty inputs like `"   "`.
  - **`.max(2000)` on message**: Protects database memory against buffer exhaustion or payload-flooding DoS attacks.
  - **`.toLowerCase()` on email**: Normalizes email addresses to guarantee consistent searching.

#### 2. Public Submission (`submitContactMessage`)
- **Lines 45–75:**
  - Step 1: Validates `req.body` using `submitContactSchema.safeParse(req.body)`. If invalid, returns `400 Bad Request` with the specific validation error message.
  - Step 2: Executes a safe parameterized insertion:
    ```typescript
    const [insertResult] = await pool.execute<ResultSetHeader>(
      "INSERT INTO contact_messages (name, email, subject, message) VALUES (?, ?, ?, ?)",
      [name, email, subject, message]
    );
    ```
  - Step 3: Returns `201 Created` with a confirmation message and the newly generated inquiry ID:
    ```json
    { "success": true, "message": "Thank you for reaching out. Your message has been received.", "data": { "id": 1, "name": "...", "email": "...", "subject": "..." } }
    ```

#### 3. Admin Search & Retrieval (`getAllContactMessages`)
- **Lines 85–125:**
  - Dynamically builds a search query:
    ```typescript
    let query = "SELECT id, name, email, subject, message, created_at FROM contact_messages WHERE 1=1";
    const params: string[] = [];

    if (search) {
      query += " AND (name LIKE ? OR email LIKE ? OR subject LIKE ? OR message LIKE ?)";
      const wildcard = `%${search.trim()}%`;
      params.push(wildcard, wildcard, wildcard, wildcard);
    }

    query += " ORDER BY created_at DESC";
    const [rows] = await pool.execute<ContactMessageRow[]>(query, params);
    ```
  - **SQL Injection Prevention:** Even though `LIKE ?` is used, the wildcard string (`%keyword%`) is passed in the parameters array. MySQL treats it purely as literal data, preventing any SQL command execution.

#### 4. Single Message Inspection & Deletion
- **`getContactMessageById(req, res)` (Lines 135–160):** Fetches complete message details by ID. Returns 404 if not found.
- **`deleteContactMessage(req, res)` (Lines 170–195):** Executes `DELETE FROM contact_messages WHERE id = ?`. Returns `200 OK` confirming message removal.

---

### C. Contact Routes & Access Boundaries (`server/src/routes/contactRoutes.ts`)

- **Public Endpoint:**
  - `POST /api/contact` $\rightarrow$ `submitContactMessage` (no authentication required so any visitor or scam victim can reach out).
- **Admin-Guarded Endpoints:**
  - `GET /api/contact` $\rightarrow$ `authenticate`, `authorize("admin")`, `getAllContactMessages`
  - `GET /api/contact/:id` $\rightarrow$ `authenticate`, `authorize("admin")`, `getContactMessageById`
  - `DELETE /api/contact/:id` $\rightarrow$ `authenticate`, `authorize("admin")`, `deleteContactMessage`
  - **Security Rule:** Any non-admin user or unauthenticated guest attempting to view inquiries receives `401 Unauthorized` or `403 Forbidden`.

---

### D. Frontend Implementations

#### 1. `client/src/pages/AboutPage.tsx`
- **Wireframe Compliance:** Built strictly following the project's Excalidraw design.
- **Header:** Centered "About Us" title with clean typography.
- **"Our Goal" Section:** A concise mission paragraph explaining digital literacy and scam awareness.
- **"How ScamSense Helps" Feature Grid:**
  Renders 3 horizontal Material UI Cards (`Grid item xs={12} md={4}`):
  1. *Message & URL Analysis:* Explains the heuristic regex patterns and Google Safe Browsing reputation checks.
  2. *Interactive Quizzes:* Explains the anti-cheat scoring and educational answer explanations.
  3. *Educational Articles:* Explains the curated cybersecurity guides on phishing, UPI fraud, and online safety.

#### 2. `client/src/pages/ContactPage.tsx`
- **Controlled React State:**
  ```typescript
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  ```
- **High-Contrast Input Styling:** Inputs use Pearl White background (`#FFFFFF`) with dark text (`#000000`) for clear readability.
- **Submission Handler (`handleSubmit`):**
  - Sends payload via native `fetch("/api/contact", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(...) })`.
  - On success (`res.ok`), resets the form fields and displays a green Material UI `<Alert>` confirming receipt.
  - On error, displays a red `<Alert>` with the backend validation message.

#### 3. `client/src/pages/admin/AdminDashboard.tsx` (Tab 0: Contact Inquiries)
- **Table of Inquiries:**
  - Lists `#` (ID), Date, Sender name and email, Subject & message preview, and an "Actions" column.
- **Search Filter Box:**
  - Real-time search input bound to `searchContact`. When the admin types, it queries `GET /api/contact?search=...`, instantly filtering inquiries by sender, email, or content.
- **Deletion Action:**
  - Clicking "Delete" opens a confirmation prompt and calls `DELETE /api/contact/:id`, instantly removing the resolved inquiry from the database.

---

### E. Test Datasets (`samples/labelled_messages.json`)

Contains curated sample test cases for demonstrating system detection accuracy:
- **Scam Samples:**
  - Urgent Electricity Bill Disconnection threats.
  - Demands to reveal Debit Card CVV / PIN to update bank KYC.
  - KBC Lucky Draw / Cash Prize lottery messages.
  - Telegram part-time job offers asking for upfront security deposits.
- **Legitimate Alert Samples:**
  - Legitimate bank transaction OTPs with "Never share OTP" safety advice.
  - Normal personal reminders and project discussions.

---

## 3. How to Set Up & Run My Module Locally

### Step 1: Configure Your Local Database
1. Open MySQL Workbench or MySQL CLI.
2. Run `db/schema.sql`. This creates the `contact_messages` table and inserts sample contact messages.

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

# Terminal 3: Run Phase 3 Automated Tests
cd server
.\test-phase3.ps1
```

---

## 4. Key Viva Questions & Answers for Gayatri

### Q1: Why is the contact submission endpoint public, while the listing endpoint is protected?
**Answer:**  
*"The submission endpoint (`POST /api/contact`) must be accessible to any visitor or scam victim seeking guidance without forcing them to register an account first. However, reading submitted inquiries reveals private user identities, emails, and fraud complaints. Therefore, viewing, searching, and deleting inquiries is strictly restricted to authenticated Administrators using our RBAC middleware (`authenticate + authorize('admin')`)."*

### Q2: How do you prevent SQL injection when searching messages?
**Answer:**  
*"We use parameterized queries through MySQL2's connection pool. When constructing search conditions with `LIKE ?`, the wildcard string (`%keyword%`) is passed inside the parameters array. MySQL treats it purely as literal data, making it impossible for user input to alter the SQL syntax or execute malicious commands."*

### Q3: What input validation is enforced on the contact form?
**Answer:**  
*"We enforce two layers of validation: on the frontend in React for immediate user feedback, and strictly on the backend using Zod schemas (`submitContactSchema`). The backend validates name length (2–50 chars), email format, subject length (3–150 chars), and limits the message to between 10 and 2000 characters to prevent buffer-exhaustion DoS attacks."*

### Q4: How is the About Us page structured according to your wireframes?
**Answer:**  
*"Our About Us page was built directly from our Excalidraw wireframe. It features a centered title, an 'Our Goal' educational mission paragraph, and three balanced horizontal Material UI cards representing ScamSense's primary capabilities: Message & URL Analysis, Cybersecurity Quizzes, and Educational Articles."*
