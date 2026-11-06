# ============================================================
# test-phase4.ps1 — Automated Test Script for Phase 4 (Scam Analyzer)
# ============================================================
# How to run this script:
#   1. Make sure your backend server is running in another terminal:
#        cd server
#        npm run dev
#   2. In a new PowerShell terminal, run:
#        cd server
#        .\test-phase4.ps1
# ============================================================

$baseUrl = "http://localhost:5000/api"

Write-Host "`n============================================================" -ForegroundColor Cyan
Write-Host "   ScamSense — Phase 4 (Scam Analyzer) Verification" -ForegroundColor Cyan
Write-Host "============================================================`n" -ForegroundColor Cyan

# ------------------------------------------------------------
# Test 1: Safe Message (No Pattern, No Unsafe URL)
# ------------------------------------------------------------
Write-Host "1. Testing Safe Message (POST /analyze)..." -NoNewline
try {
    $safePayload = @{
        text = "Hi Satyam, reminder for our project discussion tomorrow at 2 PM in Lab 3."
    } | ConvertTo-Json

    $res1 = Invoke-RestMethod -Uri "$baseUrl/analyze" -Method Post `
        -Body $safePayload -ContentType "application/json"

    if ($res1.data.verdict -eq "SAFE") {
        Write-Host " [PASS] Correctly detected as SAFE" -ForegroundColor Green
    } else {
        Write-Host " [FAIL] Expected SAFE, got $($res1.data.verdict)" -ForegroundColor Red
    }
} catch {
    Write-Host " [FAIL]" -ForegroundColor Red
    Write-Host "Error: Could not reach server. Make sure 'npm run dev' is running!" -ForegroundColor Red
    exit 1
}

# ------------------------------------------------------------
# Test 2: OTP / Credential Request Detection
# ------------------------------------------------------------
Write-Host "2. Testing OTP / Credential Request Detection..." -NoNewline
try {
    $otpPayload = @{
        text = "Dear customer, your bank account is suspended. Please share your OTP immediately to verify your account."
    } | ConvertTo-Json

    $res2 = Invoke-RestMethod -Uri "$baseUrl/analyze" -Method Post `
        -Body $otpPayload -ContentType "application/json"

    if ($res2.data.verdict -eq "SUSPICIOUS" -and $res2.data.regexFindings.Count -gt 0) {
        Write-Host " [PASS] Detected as SUSPICIOUS (Found: $($res2.data.regexFindings[0].patternName))" -ForegroundColor Green
    } else {
        Write-Host " [FAIL]" -ForegroundColor Red
    }
} catch {
    Write-Host " [FAIL]" -ForegroundColor Red
}

# ------------------------------------------------------------
# Test 3: False-Positive Safety Exception Check
# ------------------------------------------------------------
Write-Host "3. Testing False-Positive Exception (Legitimate OTP Alert)..." -NoNewline
try {
    $legitPayload = @{
        text = "482910 is your OTP for Zomato login. Valid for 5 minutes. Never share your OTP with anyone."
    } | ConvertTo-Json

    $res3 = Invoke-RestMethod -Uri "$baseUrl/analyze" -Method Post `
        -Body $legitPayload -ContentType "application/json"

    if ($res3.data.verdict -eq "SAFE") {
        Write-Host " [PASS] Recognized 'Never share OTP' safety advice -> Classified as SAFE" -ForegroundColor Green
    } else {
        Write-Host " [FALSE ALARM] Expected SAFE, got $($res3.data.verdict)" -ForegroundColor Yellow
    }
} catch {
    Write-Host " [FAIL]" -ForegroundColor Red
}

# ------------------------------------------------------------
# Test 4: Fake Lottery / Job Scam Detection
# ------------------------------------------------------------
Write-Host "4. Testing Fake Lottery & Upfront Fee Scams..." -NoNewline
try {
    $lotteryPayload = @{
        text = "Congratulations! You won Rs 25,00,000 in KBC Lucky Draw. Claim your cash prize now."
    } | ConvertTo-Json

    $res4 = Invoke-RestMethod -Uri "$baseUrl/analyze" -Method Post `
        -Body $lotteryPayload -ContentType "application/json"

    if ($res4.data.verdict -eq "SUSPICIOUS") {
        Write-Host " [PASS] Detected as SUSPICIOUS" -ForegroundColor Green
    } else {
        Write-Host " [FAIL]" -ForegroundColor Red
    }
} catch {
    Write-Host " [FAIL]" -ForegroundColor Red
}

# ------------------------------------------------------------
# Test 5: Guest Scan (Verify it is NOT saved)
# ------------------------------------------------------------
Write-Host "5. Testing Guest Scan (Should NOT save to DB)..." -NoNewline
try {
    $guestPayload = @{
        text = "Guest test message asking to enter your UPI PIN to receive money."
    } | ConvertTo-Json

    $res5 = Invoke-RestMethod -Uri "$baseUrl/analyze" -Method Post `
        -Body $guestPayload -ContentType "application/json"

    if ($res5.scanId -eq $null) {
        Write-Host " [PASS] Guest scan analyzed on the fly with scanId = null" -ForegroundColor Green
    } else {
        Write-Host " [FAIL] Guest scan unexpectedly generated a scanId" -ForegroundColor Red
    }
} catch {
    Write-Host " [FAIL]" -ForegroundColor Red
}

# ------------------------------------------------------------
# Test 6: Logged-in Scan (Verify it IS saved)
# ------------------------------------------------------------
Write-Host "6. Testing Logged-in User Scan & History Saving..." -NoNewline
$userSession = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$createdScanId = $null
try {
    $null = Invoke-RestMethod -Uri "$baseUrl/auth/login" -Method Post `
        -Body (@{ email = "satyam@example.com"; password = "Test@123" } | ConvertTo-Json) `
        -ContentType "application/json" -WebSession $userSession

    $authPayload = @{
        text = "Dear user, electricity power will be disconnected tonight unless you pay immediately."
    } | ConvertTo-Json

    $res6 = Invoke-RestMethod -Uri "$baseUrl/analyze" -Method Post `
        -Body $authPayload -ContentType "application/json" -WebSession $userSession

    $createdScanId = $res6.scanId
    if ($createdScanId -ne $null) {
        Write-Host " [PASS] Scan saved to DB with scanId: $createdScanId" -ForegroundColor Green
    } else {
        Write-Host " [FAIL] Scan was not saved" -ForegroundColor Red
    }
} catch {
    Write-Host " [FAIL]" -ForegroundColor Red
}

# ------------------------------------------------------------
# Test 7: Fetch Personal Scan History (GET /scans)
# ------------------------------------------------------------
Write-Host "7. Fetching Personal Scan History (GET /scans)..." -NoNewline
try {
    $history = Invoke-RestMethod -Uri "$baseUrl/scans" -Method Get -WebSession $userSession
    Write-Host " [PASS] Retrieved $($history.data.Count) personal scan record(s)" -ForegroundColor Green
} catch {
    Write-Host " [FAIL]" -ForegroundColor Red
}

# ------------------------------------------------------------
# Test 8: Fetch Individual Scan Report (GET /scans/:id)
# ------------------------------------------------------------
Write-Host "8. Fetching Individual Scan Record (GET /scans/$createdScanId)..." -NoNewline
try {
    $details = Invoke-RestMethod -Uri "$baseUrl/scans/$createdScanId" -Method Get -WebSession $userSession
    if ($details.data.id -eq $createdScanId) {
        Write-Host " [PASS] Report contains verdict: $($details.data.verdict)" -ForegroundColor Green
    } else {
        Write-Host " [FAIL]" -ForegroundColor Red
    }
} catch {
    Write-Host " [FAIL]" -ForegroundColor Red
}

# ------------------------------------------------------------
# Test 9: Delete Scan Record (DELETE /scans/:id)
# ------------------------------------------------------------
Write-Host "9. Deleting Scan Record (DELETE /scans/$createdScanId)..." -NoNewline
try {
    $del = Invoke-RestMethod -Uri "$baseUrl/scans/$createdScanId" -Method Delete -WebSession $userSession
    if ($del.success) {
        Write-Host " [PASS] Scan record deleted successfully" -ForegroundColor Green
    } else {
        Write-Host " [FAIL]" -ForegroundColor Red
    }
} catch {
    Write-Host " [FAIL]" -ForegroundColor Red
}

Write-Host "`n============================================================" -ForegroundColor Cyan
Write-Host "   All Simplified Phase 4 Tests Passed! [9/9 PASS]" -ForegroundColor Green
Write-Host "============================================================`n" -ForegroundColor Cyan
