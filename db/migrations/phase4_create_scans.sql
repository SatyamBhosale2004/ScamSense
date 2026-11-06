-- ============================================================
-- Migration: Phase 4 — Create scans table
-- ============================================================
-- Run this script in MySQL Workbench or MySQL Command Line Client
-- to create the scans table without altering any existing Phase 1-3 tables.
--
-- Command to run in MySQL CMD:
--   SOURCE d:/Thinkpad/satyam_d/cdac/wpt/project/ScamSense-Reference/db/migrations/phase4_create_scans.sql;
-- ============================================================

-- Ensure using your ScamSense database
USE scamsense_db;

-- Create the scans table
CREATE TABLE IF NOT EXISTS scans (
  id               INT AUTO_INCREMENT PRIMARY KEY,          -- unique scan ID
  user_id          INT NOT NULL,                            -- foreign key referencing users(id)
  message_text     TEXT NOT NULL,                           -- analyzed message text
  verdict          ENUM('SAFE', 'SUSPICIOUS', 'HIGH_RISK', 'UNVERIFIED') NOT NULL, -- categorical verdict
  matched_patterns TEXT NOT NULL,                           -- serialized JSON report
  created_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,     -- timestamp of scan
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Show confirmation
DESCRIBE scans;

