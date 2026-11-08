# ScamSense — Learn Scam Analyzer (Phase 4: Simple Regex + Google Safe Browsing)

This document provides a beginner-friendly explanation of the **Scam Analyzer** in ScamSense. It is written to help Satyam understand how the code works, reproduce it easily, and answer viva questions during project defense.

---

## 1. What Does the Scam Analyzer Do?

The ScamSense analyzer performs two straightforward tasks:

1. **Regex Pattern Matching:** Checks message text against 5 common scam patterns (OTP requests, urgent threats, fake lotteries, job scams, UPI QR scams).
2. **Google Safe Browsing URL Check:** If the message contains any website links, it queries Google's official Safe Browsing API v5 to check if those URLs are known malicious links.

```
       Incoming Message
              │
      ┌───────┴───────┐
      ▼               ▼
1. Regex Check   2. Extract URLs & Query
   (5 patterns)     Google Safe Browsing v5
      │               │
      └───────┬───────┘
              ▼
   3. Combine into Simple Verdict
      (SAFE, SUSPICIOUS, HIGH_RISK, UNVERIFIED)
              │
     Is user logged in?
      ├── YES ──► Save to DB (scans table)
      └── NO  ──► Return result without saving
```

---

## 2. What is Regular Expression (Regex) & How Do Our Patterns Work?

A **Regular Expression (Regex)** is a search pattern used to find specific words or combinations of words inside a block of text.

### The 5 Predefined Patterns in `regexAnalyzer.ts`:

1. **Credential / OTP Requests:**
   - *Regex:* `/\b(share|send|enter|give|verify)\s+(your\s+)?(otp|pin|upi\s*pin|cvv|password)\b/i`
   - *Meaning:* Matches phrases like *"share your OTP"* or *"enter UPI PIN"*.
   - *Exception:* If the message says *"Never share your OTP"* or *"Do not share OTP"*, our code skips this rule so legitimate bank notices are not wrongly flagged.

2. **Urgent Account / Service Threats:**
   - *Regex:* `/\b(account|service|electricity|power|sim)\s+(is|will\s+be)?\s*(blocked|suspended|deactivated|disconnected)\b/i`
   - *Meaning:* Matches threats like *"account will be suspended"* or *"electricity disconnected tonight"*.

3. **Fake Lottery / Prize Claims:**
   - *Regex:* `/\b(won|winner|lottery|lucky\s*draw|kbc|cash\s*prize|claim\s*(rs\.?|inr|₹)?\s*\d+)\b/i`
   - *Meaning:* Matches phrases like *"Congratulations you won 25,00,000 in KBC lottery"*.

4. **Job Offer / Upfront Fee Scams:**
   - *Regex:* `/\b(earn\s*(rs\.?|inr|₹)?\s*\d+\s*(daily|per\s*day)|part[-\s]*time\s*job|security\s*deposit|registration\s*fee)\b/i`
   - *Meaning:* Matches messages promising *"Earn Rs 5000 daily"* or demanding *"registration fee"*.

5. **UPI QR / PIN Misconceptions:**
   - *Regex:* `/\b(scan\s*(this)?\s*qr(\s*code)?\s*to\s*(receive|get)|enter\s*(upi)?\s*pin\s*to\s*(receive|get))\b/i`
   - *Meaning:* Matches claims that you need to enter your PIN or scan a QR code to receive money.

---

## 3. How Are URLs Extracted and Checked with Google?

File: `server/src/utils/googleSafeBrowsing.ts`

### Step A: URL Extraction
We use a simple regex to find any web links in the text:
```typescript
const urlPattern = /(https?:\/\/[^\s]+|[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(?:\/[^\s]*)?)/gi;
```
If a URL lacks `http://` or `https://` (e.g. `bit.ly/prize`), we add `http://` so Google can parse it.

### Step B: Querying Google Safe Browsing API v5
We use Google's official, currently supported **v5 `urls.search`** endpoint:
```
GET https://safebrowsing.googleapis.com/v5/urls:search?key=YOUR_API_KEY&urls=ENCODED_URL
```

- **Wire Format & Protocol Buffers:** The Safe Browsing v5 endpoint exclusively returns binary Protocol Buffers (`Content-Type: application/x-protobuf`). Requesting `alt=json` returns `HTTP 400 Unsupported Output Format`. Our backend includes a lightweight, zero-dependency protobuf decoder that reads the official `SearchUrlsResponse` binary payload.
- **If the API Key is not set in `.env`:** Returns `status: "NOT_CONFIGURED"`.
- **If the service cannot be reached or fails to decode:** Returns `status: "UNAVAILABLE"` with `isThreat: null`. We do NOT mark the URL as safe if Google couldn't be contacted or decoded.
- **If Google identifies the URL as a threat:** Returns `hasUnsafeUrl: true` with threat details (e.g. `SOCIAL_ENGINEERING` or `MALWARE`).
- **If Google finds no threat:** Returns `hasUnsafeUrl: false`.

### Step C: Beginner's Guide to Protocol Buffers & Binary Decoding

#### 1. What is Protocol Buffers (Protobuf)?
While REST APIs typically return text formatted as **JSON**, Google's Safe Browsing API v5 returns raw binary data called **Protocol Buffers**. Protobuf is faster and uses less network bandwidth because numbers and field names are packed as raw binary bytes rather than textual characters like `"url": "https://..."`.

#### 2. What is a Node.js `Buffer`?
In JavaScript/Node.js, a `Buffer` is a fixed-size chunk of raw memory that holds binary bytes (numbers from `0` to `255`). For example, `Buffer.from(arrayBuf)` stores the exact bytes returned from Google over the HTTP connection.

#### 3. What is a Varint (Variable-Length Quantity)?
In standard systems, a 32-bit integer always takes 4 bytes, even if the value is just `1`. 
A **Varint** saves space by using only as many bytes as needed:
- Each byte uses its lowest 7 bits for the actual number value.
- The highest bit (the 8th bit, `0x80`) is a **continuation flag**:
  - `1` means *"more bytes follow for this number"*.
  - `0` means *"this is the final byte of this number"*.
Our `readVarint()` function reads bytes until it hits one where `(byte & 0x80) === 0`, shifting bits by 7 each time. If more than 10 bytes are read, it detects an oversized/corrupt number and rejects it.

#### 4. Field Numbers & Wire Types
Every field in a Protobuf message begins with a **Tag (key)**:
$$\text{key} = (\text{field\_number} \ll 3) \mid \text{wire\_type}$$
- **Field Number (`key >> 3`):** Tells which schema field is being sent (e.g., in Google's schema, `threats = 1`).
- **Wire Type (`key & 7`):** Tells how the data is encoded:
  - `0 (Varint)`: Used for integers, booleans, and enums (like `ThreatType`).
  - `2 (Length-Delimited)`: Used for strings, byte arrays, and nested sub-messages. It starts with a varint length `L`, followed by `L` bytes of data.
  - `1 / 5`: 64-bit and 32-bit fixed numbers (used for timestamps or floats).

#### 5. How Our Custom Decoder Works
1. `decodeSearchUrlsResponse(buf)` reads tags from the root buffer.
2. When it encounters Field 1 (`threats`, wire type 2), it reads the length `L` and extracts a sub-buffer for the `ThreatUrl` message.
3. `decodeThreatUrl(subBuf)` reads Field 1 (`url` string) and Field 2 (repeated `threat_types` enum).
4. Any unknown threat enum integer is preserved explicitly (e.g. `UNKNOWN_THREAT_TYPE_9`) rather than guessing, and any unchecked link retains `isThreat: null` so it is never falsely labeled safe.

> **Viva Note:** Google Safe Browsing v5 checks the reputation of website addresses (URLs) against Google's threat database. It returns binary Protocol Buffers rather than JSON, which we decode server-side to extract verified threats. It does NOT analyze the plain text of an SMS or email.

---

## 4. How the Verdict Is Determined (Simple Categorical Verdict)

Instead of complicated mathematical scores, ScamSense uses a clean, explainable **verdict**:

| Condition | Verdict | Explanation |
|---|---|---|
| Google flags a URL as a known threat | **`HIGH_RISK`** | Google Safe Browsing confirmed the link is dangerous malware or phishing. |
| One or more scam regex patterns match | **`SUSPICIOUS`** | The message uses common scam phrases (OTP request, urgent blocking threat, fake lottery, etc.). |
| URLs present, but Google check unavailable/not configured | **`UNVERIFIED`** | Links were found, but could not be validated by Google Safe Browsing. Users are warned not to assume unverified links are safe. |
| No patterns match and no unsafe URLs | **`SAFE`** | No known scam patterns were detected. |

> **Important Disclaimer:** The API response clearly states that `SAFE` means *no known scam patterns or threats were detected in our checks*; it is not a 100% guarantee that a message is authentic. Always remain vigilant.

---

## 5. Authenticated vs. Guest Scans

File: `server/src/controllers/scanController.ts`

- **Guest Scans (Unauthenticated):**
  - Anyone can scan a message via `POST /api/analyze`.
  - The message is analyzed immediately and the report is returned.
  - Nothing is saved to the database (`scanId: null`).
- **Logged-in User Scans:**
  - If a user is logged in (verified by our `optionalAuthenticate` middleware), their scan report is saved into the `scans` table with their `user_id`.
  - A numeric `scanId` is returned.
  - The user can later view their scan history via `GET /api/scans`.
  - The user can view an individual scan via `GET /api/scans/:id`.
  - The user can delete an individual scan via `DELETE /api/scans/:id`.
  - **Security Check:** If User A attempts to view or delete User B's scan, the server rejects the request with HTTP `403 Forbidden`.

---

## 6. Purpose of Each File

| File | Purpose |
|---|---|
| `server/src/utils/regexAnalyzer.ts` | Contains the 5 scam regex patterns and the `checkRegexPatterns` function. |
| `server/src/utils/googleSafeBrowsing.ts` | Extracts URLs and queries Google Safe Browsing API v5. |
| `server/src/controllers/scanController.ts` | Controller with `analyzeMessage`, `getScanHistory`, `getScanById`, `deleteScan`. |
| `server/src/routes/scanRoutes.ts` | Connects endpoints `/api/analyze` and `/api/scans` to controller functions. |
| `server/src/middleware/authMiddleware.ts` | Contains `optionalAuthenticate` (for guests/users) and `authenticate` (for scan history). |

---

## 7. Common Viva Questions & Answers

### Q1: What is the core logic of ScamSense?
**Answer:** "ScamSense uses a two-pillar analyzer: First, it scans message text using predefined regular expressions to detect social engineering tactics like OTP requests, urgent account blocking, and fake lottery rewards. Second, if the message contains web links, it queries Google Safe Browsing API v5 to check if the URLs are known malicious sites."

### Q2: What endpoint of Google Safe Browsing does your project use?
**Answer:** "We use the Google Safe Browsing API v5 `urls.search` GET endpoint (`https://safebrowsing.googleapis.com/v5/urls:search`). We do not use the deprecated v4 threatMatches endpoint."

### Q3: How do you avoid false alarms when a bank SMS says 'Do not share your OTP'?
**Answer:** "Our credential harvesting rule has an exception check. If the text matches safety phrases like 'Never share your OTP' or 'Do not share OTP', our code skips the rule so the bank notification remains classified as SAFE."

### Q4: How is scan history protected between users?
**Answer:** "Endpoints `/api/scans` and `/api/scans/:id` use our `authenticate` middleware. When viewing or deleting a scan, the controller checks `scan.user_id === req.user.id`. If another user tries to access the record, the server returns HTTP 403 Forbidden."

---

## 8. Frontend Scan Page (`ScanPage.tsx`)

File: `client/src/pages/ScanPage.tsx`

### Architecture & Wireframe Layout

The Scan page strictly follows the Excalidraw wireframe design:

```
┌────────────────────────────────────────────────────────────────────────┐
│                        VALIDATE YOUR MESSAGE                           │
│                   Check here if msg is a scam or not?                  │
└────────────────────────────────────────────────────────────────────────┘

┌────────────────────────────────────────────────────────────────────────┐
│ MAIN CARD (Pearl White #F2F4FE)                                        │
│                                                                        │
│ ┌───────────────────────────┐ ┌──────────────────────────────────────┐ │
│ │ ENTER MSG                 │ │ MSG REPORT                           │ │
│ │                           │ │ ┌──────────────┐ ┌─────────────────┐ │ │
│ │ [ Textarea for message ]  │ │ │ VERDICT BOX  │ │ WHY VERDICT     │ │ │
│ │                           │ │ │ HIGH RISK /  │ │ - Regex matches │ │ │
│ │ [ Analyze Button ]        │ │ │ SUSPICIOUS / │ │ - Safe Browsing │ │ │
│ │                           │ │ │ SAFE /       │ │ ─────────────── │ │ │
│ │                           │ │ │ UNVERIFIED   │ │ DISCLAIMER BOX  │ │ │
│ │                           │ │ └──────────────┘ └─────────────────┘ │ │
│ └───────────────────────────┘ └──────────────────────────────────────┘ │
└────────────────────────────────────────────────────────────────────────┘

┌────────────────────────────────────────────────────────────────────────┐
│ SCAN HISTORY                                                           │
│ (Table with Date, Message snippet, Verdict badge for logged-in users)  │
│ (Or informative callout prompt for guests)                             │
└────────────────────────────────────────────────────────────────────────┘
```

### Key Frontend Mechanisms:

1. **Dual State Flow:**
   - On page mount, `useEffect` calls `GET /api/auth/me`. If the user is logged in (`200 OK`), `isLoggedIn` is set to `true` and their history is loaded via `GET /api/scans`.
   - If not logged in (`401 Unauthorized`), the component gracefully sets `isLoggedIn = false`. Guests can still analyze messages without restriction.

2. **Analysis Submission (`POST /api/analyze`):**
   - User inputs SMS or URL text and clicks **Analyze**.
   - React sends `{ text: messageText }` to `/api/analyze` (forwarded via Vite proxy).
   - Upon response:
     - Sets `report` state with verdict, findings, and Google Safe Browsing status.
     - If user is authenticated, calls `loadHistory()` immediately to append the new scan to their table.

3. **High-Contrast Input Styling:**
   - Uses `lightInputStyles` with `color: "#000000 !important"` and `WebkitTextFillColor: "#000000 !important"` so typed input on the white textarea is always visible and black.

4. **Verdict Badges:**
   - **`HIGH_RISK`**: Red (`#DC2626`)
   - **`SUSPICIOUS`**: Amber (`#D97706`)
   - **`UNVERIFIED`**: Gray (`#4B5563`)
   - **`SAFE`**: Emerald Green (`#059669`)


