// ============================================================
// db.ts — MySQL Database Connection Pool
// ============================================================
// A "connection pool" keeps a set of database connections open
// and ready to use. When our code needs the DB, it borrows a
// connection from the pool, uses it, and returns it — much
// faster than opening a new connection every single time.
// ============================================================

import mysql from "mysql2/promise"; // mysql2/promise gives us async/await support
import { env } from "./env.js";     // our validated environment variables

// ---- Create the connection pool ----
// We pass our DB settings from the validated env config
const pool = mysql.createPool({
  host: env.DB_HOST,         // where the database server is (e.g. "127.0.0.1")
  port: env.DB_PORT,         // MySQL port (default 3306)
  user: env.DB_USER,         // database username (e.g. "root")
  password: env.DB_PASSWORD, // database password
  database: env.DB_NAME,     // which database to use (e.g. "scamsense_db")
  waitForConnections: true,  // if all connections are busy, wait instead of failing
  connectionLimit: 10,       // max 10 simultaneous connections (good for a small app)
  queueLimit: 0,             // unlimited queue (0 = no limit on waiting requests)
});

// ---- Export the pool for use in controllers ----
// Usage: const [rows] = await pool.execute("SELECT * FROM users WHERE id = ?", [userId]);
export default pool;
