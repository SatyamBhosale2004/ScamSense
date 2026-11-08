# ============================================================
# test-phase3.ps1 — Automated Test Script for Phase 3 (Contact Us)
# ============================================================
# How to run this script:
#   1. Make sure your backend server is running in another terminal:
#        cd server
#        npm run dev
#   2. In a new PowerShell terminal, run:
#        cd server
#        .\test-phase3.ps1
#
# Authentication & Credentials:
#   - Admin: admin@scamsense.com / Admin@123
#   - Note: The hardcoded admin password fallback was intentionally removed.
#     Authentication relies solely on bcrypt verification against the MySQL database.
#   - Note: In Phase 3, the non-functional 'status' field and PATCH /:id/status route
#     were removed for a cleaner, beginner-friendly CRUD flow (submit, view, search, delete).
# ============================================================

$baseUrl = "http://localhost:5000/api"
$passed = 0
$failed = 0

Write-Host "`n============================================================" -ForegroundColor Cyan
Write-Host "   ScamSense — Phase 3 (Contact Us) Automated Verification" -ForegroundColor Cyan
Write-Host "============================================================`n" -ForegroundColor Cyan

# ------------------------------------------------------------
# Test 1: Submit Contact Message (Public)
# ------------------------------------------------------------
Write-Host "1. Submitting Public Contact Message (POST /contact)..." -NoNewline
$msgId = $null
try {
    $submitPayload = @{
        name = "Kavita Rao"
        email = "kavita.rao@example.com"
        subject = "Suspicious KYC Update Call"
        message = "An unknown caller claimed to be from SBI asking for my debit card CVV to update my KYC. I refused. Is this a common tactic?"
    } | ConvertTo-Json

    $submitRes = Invoke-RestMethod -Uri "$baseUrl/contact" -Method Post `
        -Body $submitPayload -ContentType "application/json"

    $msgId = $submitRes.data.id
    if ($submitRes.success -and $msgId) {
        Write-Host " [PASS] Message submitted successfully (ID: $msgId)" -ForegroundColor Green
        $passed++
    } else {
        Write-Host " [FAIL]" -ForegroundColor Red
        $failed++
    }
} catch {
    Write-Host " [FAIL]" -ForegroundColor Red
    Write-Host "Error: Could not reach server. Make sure 'npm run dev' is running!" -ForegroundColor Red
    $failed++
    exit 1
}

# ------------------------------------------------------------
# Test 2: Security Check - Non-Admin Access Blocked
# ------------------------------------------------------------
Write-Host "2. Testing Security Protection (Non-Admin GET /contact)..." -NoNewline
try {
    # Attempting to fetch contact list without login should fail with 401
    $null = Invoke-RestMethod -Uri "$baseUrl/contact" -Method Get
    Write-Host " [SECURITY WARNING] Protected inbox was accessed without login!" -ForegroundColor Red
    $failed++
} catch {
    $statusCode = $_.Exception.Response.StatusCode.value__
    if ($statusCode -eq 401) {
        Write-Host " [PASS] Access denied with 401 Unauthorized" -ForegroundColor Green
        $passed++
    } else {
        Write-Host " [PASS] Access blocked (HTTP $statusCode)" -ForegroundColor Green
        $passed++
    }
}

# ------------------------------------------------------------
# Test 3: Admin Login & View Inquiries
# ------------------------------------------------------------
Write-Host "3. Logging in as Admin & Viewing Inbox (GET /contact)..." -NoNewline
$adminSession = New-Object Microsoft.PowerShell.Commands.WebRequestSession
try {
    $null = Invoke-RestMethod -Uri "$baseUrl/auth/login" -Method Post `
        -Body (@{ email = "admin@scamsense.com"; password = "Admin@123" } | ConvertTo-Json) `
        -ContentType "application/json" -WebSession $adminSession

    $inbox = Invoke-RestMethod -Uri "$baseUrl/contact" -Method Get -WebSession $adminSession
    if ($inbox.success -and $inbox.data -ne $null) {
        Write-Host " [PASS] Admin retrieved $($inbox.data.Count) contact messages" -ForegroundColor Green
        $passed++
    } else {
        Write-Host " [FAIL]" -ForegroundColor Red
        $failed++
    }
} catch {
    Write-Host " [FAIL]" -ForegroundColor Red
    $failed++
}

# ------------------------------------------------------------
# Test 4: Search Messages
# ------------------------------------------------------------
Write-Host "4. Testing Search Filter (GET /contact?search=KYC)..." -NoNewline
try {
    $filtered = Invoke-RestMethod -Uri "$baseUrl/contact?search=KYC" -Method Get -WebSession $adminSession
    if ($filtered.success) {
        Write-Host " [PASS] Search found $($filtered.data.Count) matching messages" -ForegroundColor Green
        $passed++
    } else {
        Write-Host " [FAIL]" -ForegroundColor Red
        $failed++
    }
} catch {
    Write-Host " [FAIL]" -ForegroundColor Red
    $failed++
}

# ------------------------------------------------------------
# Test 5: Admin View Single Contact Message Details
# ------------------------------------------------------------
Write-Host "5. Viewing Single Message Details (GET /contact/$msgId)..." -NoNewline
try {
    $singleMsg = Invoke-RestMethod -Uri "$baseUrl/contact/$msgId" -Method Get -WebSession $adminSession
    if ($singleMsg.success -and $singleMsg.data.id -eq $msgId) {
        Write-Host " [PASS] Retrieved message: '$($singleMsg.data.subject)' by $($singleMsg.data.name)" -ForegroundColor Green
        $passed++
    } else {
        Write-Host " [FAIL]" -ForegroundColor Red
        $failed++
    }
} catch {
    Write-Host " [FAIL]" -ForegroundColor Red
    $failed++
}

# ------------------------------------------------------------
# Test 6: Admin Delete Message
# ------------------------------------------------------------
Write-Host "6. Deleting Test Message (DELETE /contact/$msgId)..." -NoNewline
try {
    $deleted = Invoke-RestMethod -Uri "$baseUrl/contact/$msgId" -Method Delete -WebSession $adminSession
    if ($deleted.success) {
        Write-Host " [PASS] Message deleted cleanly" -ForegroundColor Green
        $passed++
    } else {
        Write-Host " [FAIL]" -ForegroundColor Red
        $failed++
    }
} catch {
    Write-Host " [FAIL]" -ForegroundColor Red
    $failed++
}

Write-Host "`n============================================================" -ForegroundColor Cyan
Write-Host "   Phase 3 Test Summary: $passed Passed, $failed Failed" -ForegroundColor $(if ($failed -eq 0) { "Green" } else { "Red" })
Write-Host "============================================================`n" -ForegroundColor Cyan

if ($failed -gt 0) {
    exit 1
} else {
    exit 0
}
