-- ============================================================
-- schema.sql — Database Schema for ScamSense
-- ============================================================
-- Run this file once to set up the database and tables:
--   mysql -u root -p < schema.sql
-- ============================================================

-- Create the database if it doesn't already exist
CREATE DATABASE IF NOT EXISTS scamsense_db;

-- Switch to our database
USE scamsense_db;

-- ============================================================
-- Users table — Stores user accounts
-- ============================================================
CREATE TABLE IF NOT EXISTS users (
  id          INT AUTO_INCREMENT PRIMARY KEY,               -- unique user ID, auto-incremented
  name        VARCHAR(50)  NOT NULL,                        -- user's display name (2-50 chars)
  email       VARCHAR(100) NOT NULL UNIQUE,                 -- user's email (must be unique)
  password    VARCHAR(255) NOT NULL,                        -- bcrypt-hashed password
  role        ENUM('user', 'admin') NOT NULL DEFAULT 'user', -- user role (default: 'user')
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,          -- when the account was created
  updated_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP -- last update time
);

-- ============================================================
-- Default admin account
-- ============================================================
-- Email:    admin@scamsense.com
-- Password: Admin@123
-- The hash below was generated with: bcrypt.hash("Admin@123", 10)
INSERT INTO users (name, email, password, role) VALUES
('Admin', 'admin@scamsense.com', '$2b$10$xYy1J2Re1/N5EcjKd7S1jeyjh.jHTgZtfQXfR9soHG7Hqu3RVU.rC', 'admin');
