# ScamSense — Gayatri's Technical Implementation & Project Defense Guide

---

## 1. Module Scope & Responsibilities

My module in ScamSense encompasses the **Static Presentation Experience**, the **Dynamic Contact & Fraud Inquiries System (Full-Stack)**, and the **Test Datasets & Sample Payloads**:

1. **Frontend Presentation & About Us Experience:**
   - Designed and implemented `AboutPage.tsx` strictly following the project's Excalidraw wireframes.
   - Centered "About Us" heading, concise "Our Goal" educational mission statement, and 3 balanced horizontal Material UI Cards introducing ScamSense capabilities:
     1. *Message & URL Analysis*
     2. *Interactive Quizzes*
     3. *Educational Articles*
2. **Contact Us Full-Stack Module:**
   - **Database:** Normalized `contact_messages` table in MySQL (`id`, `name`, `email`, `subject`, `message`, `created_at`).
   - **Backend Controller (`contactController.ts`):**
     - Public submission (`POST /api/contact`) allowing any visitor or scam victim to report fraud without requiring an account.
     - Admin-guarded inbox (`GET /api/contact`) ordered by newest first (`ORDER BY created_at DESC`).
     - Real-time parameterized search (`?search=...`) across sender name, email, subject, and message body.
     - Single message inspection (`GET /api/contact/:id`).
     - Message deletion (`DELETE /api/contact/:id`) for removing resolved inquiries.
   - **Backend Routes (`contactRoutes.ts`):** Public vs. Role-Based Access Control (`authenticate + authorize("admin")`).
   - **Frontend Contact Form (`ContactPage.tsx`):**
     - Pearl White card design matching the project aesthetic.
     - Controlled React state (`useState`) with high-contrast inputs (`#000000` text).
     - Client-side validation and responsive alert feedback upon submission.
   - **Admin Contact Inquiries Tab:**
     - Contact Inquiries view in the Admin Control Panel (`AdminDashboard.tsx`) with search filter and one-click deletion.
3. **QA Test Datasets & Verification:**
   - Curated dataset in `samples/labelled_messages.json` containing labelled scam patterns and legitimate bank alert messages for system testing.
   - Automated verification script (`server/test-phase3.ps1`) testing public submissions, security boundaries (401 blocking), search filters, and deletions.

---

## 2. Inventory of Assigned Files

### Database
- `db/schema.sql` (Table: `contact_messages` and initial test seeds)

### Backend Server (`server/src/`)
- `controllers/contactController.ts` (Submission, listing, search filter, inspection, deletion)
- `routes/contactRoutes.ts` (Public POST and admin-guarded GET/DELETE endpoints)

### Frontend Client (`client/src/`)
- `pages/AboutPage.tsx` (About Us, Our Goal, 3 Feature Cards)
- `pages/ContactPage.tsx` (Public contact form, controlled inputs, feedback alerts)
- `pages/admin/AdminDashboard.tsx` (Contact Inquiries tab, search filter, delete actions)

### Test Data & Verification
- `samples/labelled_messages.json` (Curated test cases for scam detection)
- `server/test-phase3.ps1` (Automated PowerShell test script for the contact module)

---

## 3. How to Set Up & Run My Module Locally

### Step 1: Configure Your Local Database
1. Open MySQL Workbench or MySQL CLI.
2. Run the script `db/schema.sql`. This creates the `contact_messages` table and inserts sample contact inquiries.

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
.\test-phase3.ps1
```
This script tests public message submission, confirms that unauthenticated users cannot view the inbox (HTTP 401), logs in as admin to retrieve inquiries, tests keyword search, and verifies clean message deletion.

---

## 4. Deep-Dive: Code Implementation & Internal Workings

### A. Database Schema (`contact_messages`)
File: `db/schema.sql`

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

- **Clean 4-Field Design:** Focuses on the core inquiry data (`name`, `email`, `subject`, `message`).
- **Audit Timestamp:** `created_at` records the exact submission timestamp, allowing inquiries to be displayed with the newest at the top.

---

### B. Controller Logic & Security (`contactController.ts`)

#### 1. Input Validation with Zod
```typescript
const submitContactSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").max(50).trim(),
  email: z.string().email("Please provide a valid email address").trim().toLowerCase(),
  subject: z.string().min(3, "Subject must be at least 3 characters").max(150).trim(),
  message: z.string().min(10, "Message must be at least 10 characters").max(2000).trim(),
});
```
- **`.trim()`**: Eliminates leading/trailing whitespace to prevent submissions consisting only of spaces.
- **`.max(2000)` on message**: Protects database memory against buffer exhaustion or payload-flooding DoS attacks.
- **`.toLowerCase()` on email**: Normalizes email addresses for consistent querying.

---

#### 2. Public Submission (`submitContactMessage`)
```typescript
export const submitContactMessage = async (req: Request, res: Response): Promise<void> => {
  const parsed = submitContactSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: parsed.error.issues[0].message });
    return;
  }

  const { name, email, subject, message } = parsed.data;

  const [insertResult] = await pool.execute<ResultSetHeader>(
    "INSERT INTO contact_messages (name, email, subject, message) VALUES (?, ?, ?, ?)",
    [name, email, subject, message]
  );

  res.status(201).json({
    success: true,
    message: "Thank you for reaching out. Your message has been received.",
    data: { id: insertResult.insertId, name, email, subject },
  });
};
```
- **Public Accessibility:** No authentication middleware is placed on this endpoint, ensuring any student or fraud victim can report an incident immediately without registering.
- **Safe Parameterized SQL:** Question mark placeholders (`?`) ensure user input is treated strictly as literal data.

---

#### 3. Admin Search & Retrieval (`getAllContactMessages`)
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
- **Dynamic Wildcard Search:** Allows administrators to search by keyword across sender names, email domains, subject lines, or message content.
- **SQL Injection Prevention:** Even with `LIKE`, the wildcard string (`%keyword%`) is passed in the parameters array, preventing SQL manipulation.

---

### C. Frontend Architecture (`ContactPage.tsx` & `AboutPage.tsx`)

#### 1. Controlled Form State (`ContactPage.tsx`)
- Form inputs are bound to React state:
  ```typescript
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  ```
- Submits via native `fetch("/api/contact", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(...) })`.
- Handles success and error states using Material UI `<Alert>` components.

#### 2. Wireframe Compliance (`AboutPage.tsx`)
- Renders 3 horizontal feature cards on desktop (`Grid item xs={12} md={4}`):
  1. **Message & URL Analysis:** Details regex and threat intelligence scanning.
  2. **Quizzes:** Details interactive learning and server-side scoring.
  3. **Educational Articles:** Details scam patterns, UPI fraud awareness, and prevention tips.

---

## 5. Mock Viva & Project Defense Questions

### Q1: Why is the contact submission endpoint public, while the listing endpoint is protected?
**Answer:**  
*"The submission endpoint (`POST /api/contact`) must be publicly accessible so any victim of a scam or visitor seeking help can reach out immediately without having to create an account first. However, reading submitted messages contains private user details, emails, and fraud reports. Therefore, listing, searching, and deleting messages is strictly restricted to authenticated Administrators using our RBAC middleware (`authenticate + authorize('admin')`)."*

### Q2: How do you prevent SQL injection when an administrator searches for a keyword?
**Answer:**  
*"We use parameterized queries via the MySQL2 connection pool. When constructing the SQL condition `name LIKE ? OR message LIKE ?`, the wildcard string (`%keyword%`) is passed inside the parameters array. MySQL treats the wildcard purely as data to match against, making it impossible for user input to alter the SQL syntax or execute arbitrary commands."*

### Q3: What validation do you perform on the contact form?
**Answer:**  
*"We perform two layers of validation: on the frontend in React to give instant feedback (checking for valid email format and required fields), and strictly on the backend using Zod. The backend enforces minimum lengths (e.g. at least 10 characters for the message) and caps the message at 2000 characters to prevent buffer exhaustion attacks."*

### Q4: How is your About Us page structured?
**Answer:**  
*"Our About Us page was designed directly from our Excalidraw wireframe. It features a centered heading, an 'Our Goal' statement highlighting digital awareness, and three horizontal Material UI cards representing the core modules of ScamSense: Message & URL Analysis, Cybersecurity Quizzes, and Educational Articles."*
