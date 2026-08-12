import initSqlJs from 'sql.js';
import fs from 'fs';
import path from 'path';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
const dbFile = process.env.DATABASE_FILE || path.join(dataDir, 'db.sqlite');

let SQL = null;
let database = null;

// Initialize database
export async function initDB() {
  if (database) return database;
  
  SQL = await initSqlJs();
  
  // Load existing database or create new one
  if (fs.existsSync(dbFile)) {
    const filebuffer = fs.readFileSync(dbFile);
    database = new SQL.Database(filebuffer);
  } else {
    database = new SQL.Database();
  }
  
  // Initialize tables
  database.run(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE,
      password TEXT,
      created_at TEXT,
      kyc_status TEXT DEFAULT 'unsubmitted',
      kyc_data TEXT
    );

    CREATE TABLE IF NOT EXISTS wallets (
      user_id TEXT PRIMARY KEY,
      balance INTEGER DEFAULT 0,
      invested INTEGER DEFAULT 0,
      auto_invest INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      amount INTEGER,
      type TEXT,
      created_at TEXT
    );

    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY,
      name TEXT,
      interval_seconds INTEGER,
      percent REAL,
      last_run TEXT,
      next_run TEXT,
      enabled INTEGER DEFAULT 1
    );
  `);
  
  saveDB();
  return database;
}

function saveDB() {
  if (database) {
    const data = database.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(dbFile, buffer);
  }
}

class PreparedStatement {
  constructor(db, sql) {
    this.db = db;
    this.sql = sql;
  }
  
  run(...params) {
    this.db.run(this.sql, params);
    saveDB();
    return this;
  }
  
  get(...params) {
    const stmt = this.db.prepare(this.sql);
    stmt.bind(params);
    if (stmt.step()) {
      const row = stmt.getAsObject();
      stmt.free();
      return row;
    }
    stmt.free();
    return undefined;
  }
  
  all(...params) {
    const stmt = this.db.prepare(this.sql);
    stmt.bind(params);
    const results = [];
    while (stmt.step()) {
      results.push(stmt.getAsObject());
    }
    stmt.free();
    return results;
  }
}

export const db = {
  prepare(sql) {
    if (!database) throw new Error('Database not initialized. Call initDB() first.');
    return new PreparedStatement(database, sql);
  },
  
  exec(sql) {
    if (!database) throw new Error('Database not initialized. Call initDB() first.');
    return database.run(sql);
  },
  
  close() {
    if (database) {
      saveDB();
      database.close();
      database = null;
    }
  }
};

export default db;
