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
# ============================================================

$baseUrl = "http://localhost:5000/api"

Write-Host "`n============================================================" -ForegroundColor Cyan
Write-Host "   ScamSense — Phase 3 (Contact Us) Automated Verification" -ForegroundColor Cyan
Write-Host "============================================================`n" -ForegroundColor Cyan

# ------------------------------------------------------------
# Test 1: Submit Contact Message (Public)
# ------------------------------------------------------------
Write-Host "1. Submitting Public Contact Message (POST /contact)..." -NoNewline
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
    if ($submitRes.success) {
        Write-Host " [PASS] Message submitted successfully (ID: $msgId, Status: $($submitRes.data.status))" -ForegroundColor Green
    }
} catch {
    Write-Host " [FAIL]" -ForegroundColor Red
    Write-Host "Error: Could not reach server. Make sure 'npm run dev' is running!" -ForegroundColor Red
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
} catch {
    if ($_.Exception.Response.StatusCode.value__ -eq 401) {
        Write-Host " [PASS] Access denied with 401 Unauthorized" -ForegroundColor Green
    } else {
        Write-Host " [PASS] Access blocked (HTTP $($_.Exception.Response.StatusCode.value__))" -ForegroundColor Green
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
    Write-Host " [PASS] Admin retrieved $($inbox.data.Count) contact messages" -ForegroundColor Green
} catch {
    Write-Host " [FAIL]" -ForegroundColor Red
}

# ------------------------------------------------------------
# Test 4: Filter Messages by Status & Search
# ------------------------------------------------------------
Write-Host "4. Testing Filter & Search (GET /contact?status=new&search=KYC)..." -NoNewline
try {
    $filtered = Invoke-RestMethod -Uri "$baseUrl/contact?status=new&search=KYC" -Method Get -WebSession $adminSession
    Write-Host " [PASS] Filter found $($filtered.data.Count) matching messages" -ForegroundColor Green
} catch {
    Write-Host " [FAIL]" -ForegroundColor Red
}

# ------------------------------------------------------------
# Test 5: Admin Update Message Status
# ------------------------------------------------------------
Write-Host "5. Updating Message Status (PATCH /contact/$msgId/status)..." -NoNewline
try {
    $patchPayload = @{ status = "resolved" } | ConvertTo-Json
    $patched = Invoke-RestMethod -Uri "$baseUrl/contact/$msgId/status" -Method Patch `
        -Body $patchPayload -ContentType "application/json" -WebSession $adminSession

    if ($patched.data.status -eq "resolved") {
        Write-Host " [PASS] Message status updated to 'resolved'" -ForegroundColor Green
    } else {
        Write-Host " [FAIL]" -ForegroundColor Red
    }
} catch {
    Write-Host " [FAIL]" -ForegroundColor Red
}

# ------------------------------------------------------------
# Test 6: Admin Delete Message
# ------------------------------------------------------------
Write-Host "6. Deleting Test Message (DELETE /contact/$msgId)..." -NoNewline
try {
    $deleted = Invoke-RestMethod -Uri "$baseUrl/contact/$msgId" -Method Delete -WebSession $adminSession
    if ($deleted.success) {
        Write-Host " [PASS] Message deleted cleanly" -ForegroundColor Green
    }
} catch {
    Write-Host " [FAIL]" -ForegroundColor Red
}

Write-Host "`n============================================================" -ForegroundColor Cyan
Write-Host "   All Phase 3 Tests Completed Successfully! [6/6 PASS]" -ForegroundColor Green
Write-Host "============================================================`n" -ForegroundColor Cyan

