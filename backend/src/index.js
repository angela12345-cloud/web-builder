import express from 'express';
import dotenv from 'dotenv';
import cors from 'cors';
import { v4 as uuidv4 } from 'uuid';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import db, { initDB } from './db.js';
import simulateEngine from './simulateEngine.js';
import jobsScheduler from './jobsScheduler.js';

dotenv.config();
const app = express();
app.use(cors());
app.use(express.json());

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret';

function createUserRow(user) {
  const now = new Date().toISOString();
  db.prepare('INSERT INTO users (id,email,password,created_at) VALUES (?,?,?,?)')
    .run(user.id, user.email, user.password, now);
  db.prepare('INSERT OR IGNORE INTO wallets (user_id,balance,invested) VALUES (?,?,?)')
    .run(user.id, 0, 0);
}

app.post('/api/auth/register', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Missing fields' });
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) return res.status(400).json({ error: 'User exists' });
  const id = uuidv4();
  const hashed = bcrypt.hashSync(password, 8);
  createUserRow({ id, email, password: hashed });
  const token = jwt.sign({ id, email }, JWT_SECRET);
  res.json({ token });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user) return res.status(400).json({ error: 'Invalid credentials' });
  if (!bcrypt.compareSync(password, user.password)) return res.status(400).json({ error: 'Invalid credentials' });
  const token = jwt.sign({ id: user.id, email: user.email }, JWT_SECRET);
  res.json({ token });
});

function authMiddleware(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth) return res.status(401).json({ error: 'Unauthorized' });
  const token = auth.replace('Bearer ', '');
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload;
    next();
  } catch (e) {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

app.get('/api/users/me', authMiddleware, (req, res) => {
  const user = db.prepare('SELECT id,email,created_at,kyc_status,kyc_data FROM users WHERE id = ?').get(req.user.id);
  if (user && user.kyc_data) {
    try { user.kyc_data = JSON.parse(user.kyc_data); } catch (e) {}
  }
  const wallet = db.prepare('SELECT balance,invested,auto_invest FROM wallets WHERE user_id = ?').get(req.user.id);
  res.json({ user, wallet });
});

app.get('/health', (req, res) => res.json({ ok: true }));

// KYC mock endpoint: accept simple fields and mark verified
app.post('/api/kyc/submit', authMiddleware, (req, res) => {
  const { fullName, ssnLast4 } = req.body;
  if (!fullName || !ssnLast4) return res.status(400).json({ error: 'Missing KYC fields' });
  const data = { fullName, ssnLast4 };
  db.prepare('UPDATE users SET kyc_status = ?, kyc_data = ? WHERE id = ?')
    .run('verified', JSON.stringify(data), req.user.id);
  res.json({ kyc: 'verified' });
});

// Record a transaction and compute round-up
app.post('/api/roundup', authMiddleware, (req, res) => {
  const { amount } = req.body; // in cents, positive for purchase
  if (typeof amount !== 'number') return res.status(400).json({ error: 'amount required in cents' });
  // Compute roundup to next dollar
  const roundup = (100 - (amount % 100)) % 100;
  const spare = roundup;
  const txId = uuidv4();
  const now = new Date().toISOString();
  db.prepare('INSERT INTO transactions (id,user_id,amount,type,created_at) VALUES (?,?,?,?,?)')
    .run(txId, req.user.id, amount, 'purchase', now);
  if (spare > 0) {
    const roundupTx = uuidv4();
    db.prepare('INSERT INTO transactions (id,user_id,amount,type,created_at) VALUES (?,?,?,?,?)')
      .run(roundupTx, req.user.id, spare, 'roundup', now);
    // Decide whether to auto-invest or add to balance
    const wallet = db.prepare('SELECT balance,invested,auto_invest FROM wallets WHERE user_id = ?').get(req.user.id);
    if (wallet && wallet.auto_invest) {
      db.prepare('UPDATE wallets SET invested = invested + ? WHERE user_id = ?').run(spare, req.user.id);
    } else {
      db.prepare('UPDATE wallets SET balance = balance + ? WHERE user_id = ?').run(spare, req.user.id);
    }
  }
  const wallet = db.prepare('SELECT balance,invested FROM wallets WHERE user_id = ?').get(req.user.id);
  res.json({ roundup: spare, wallet });
});

// Toggle auto-invest on wallet
app.post('/api/wallet/auto-invest', authMiddleware, (req, res) => {
  const { enabled } = req.body;
  const val = enabled ? 1 : 0;
  db.prepare('UPDATE wallets SET auto_invest = ? WHERE user_id = ?').run(val, req.user.id);
  const wallet = db.prepare('SELECT balance,invested,auto_invest FROM wallets WHERE user_id = ?').get(req.user.id);
  res.json(wallet);
});

// Withdraw balance (simulate payout)
app.post('/api/wallet/withdraw', authMiddleware, (req, res) => {
  const { amount } = req.body; // cents
  if (typeof amount !== 'number') return res.status(400).json({ error: 'amount required in cents' });
  const wallet = db.prepare('SELECT balance FROM wallets WHERE user_id = ?').get(req.user.id);
  if (!wallet || wallet.balance < amount) return res.status(400).json({ error: 'Insufficient balance' });
  db.prepare('UPDATE wallets SET balance = balance - ? WHERE user_id = ?').run(amount, req.user.id);
  const txId = uuidv4();
  const now = new Date().toISOString();
  db.prepare('INSERT INTO transactions (id,user_id,amount,type,created_at) VALUES (?,?,?,?,?)')
    .run(txId, req.user.id, -amount, 'withdraw', now);
  const updated = db.prepare('SELECT balance,invested FROM wallets WHERE user_id = ?').get(req.user.id);
  res.json(updated);
});

app.get('/api/wallet', authMiddleware, (req, res) => {
  const wallet = db.prepare('SELECT balance,invested FROM wallets WHERE user_id = ?').get(req.user.id);
  res.json(wallet);
});

// Invest spare change: move from balance to invested
app.post('/api/invest', authMiddleware, (req, res) => {
  const { amount } = req.body; // cents
  if (typeof amount !== 'number') return res.status(400).json({ error: 'amount required in cents' });
  const wallet = db.prepare('SELECT balance,invested FROM wallets WHERE user_id = ?').get(req.user.id);
  if (wallet.balance < amount) return res.status(400).json({ error: 'Insufficient balance' });
  db.prepare('UPDATE wallets SET balance = balance - ?, invested = invested + ? WHERE user_id = ?')
    .run(amount, amount, req.user.id);
  const txId = uuidv4();
  const now = new Date().toISOString();
  db.prepare('INSERT INTO transactions (id,user_id,amount,type,created_at) VALUES (?,?,?,?,?)')
    .run(txId, req.user.id, amount, 'invest', now);
  const updated = db.prepare('SELECT balance,invested FROM wallets WHERE user_id = ?').get(req.user.id);
  res.json(updated);
});

// Admin: simulate earnings (credit invested amount by percent)
app.post('/api/admin/simulate-earnings', (req, res) => {
  const { percent } = req.body; // e.g., 1 = 1%
  if (typeof percent !== 'number') return res.status(400).json({ error: 'percent required' });
  try {
    const out = simulateEngine.applyEarnings(percent);
    res.json({ credited: true, ...out });
  } catch (e) {
    res.status(500).json({ error: 'simulation error' });
  }
});

function isAdmin(req) {
  return req.user && req.user.email === 'admin@example.com';
}

// Jobs endpoints
app.post('/api/admin/jobs', authMiddleware, (req, res) => {
  if (!isAdmin(req)) return res.status(403).json({ error: 'forbidden' });
  const { name, interval_seconds, percent } = req.body;
  if (!name || !interval_seconds || !percent) return res.status(400).json({ error: 'missing fields' });
  const job = jobsScheduler.createJob({ name, interval_seconds, percent });
  res.json(job);
});

app.get('/api/admin/jobs', authMiddleware, (req, res) => {
  if (!isAdmin(req)) return res.status(403).json({ error: 'forbidden' });
  const jobs = jobsScheduler.listJobs();
  res.json(jobs);
});

app.post('/api/admin/jobs/:id/run', authMiddleware, (req, res) => {
  if (!isAdmin(req)) return res.status(403).json({ error: 'forbidden' });
  try {
    const out = jobsScheduler.runJobNow(req.params.id);
    res.json(out);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// User transactions
app.get('/api/transactions', authMiddleware, (req, res) => {
  const rows = db.prepare('SELECT * FROM transactions WHERE user_id = ? ORDER BY created_at DESC').all(req.user.id);
  res.json(rows);
});

// Admin view of all transactions (earnings history)
app.get('/api/admin/transactions', authMiddleware, (req, res) => {
  if (!isAdmin(req)) return res.status(403).json({ error: 'forbidden' });
  const rows = db.prepare('SELECT * FROM transactions WHERE type = ? ORDER BY created_at DESC').all('earning');
  res.json(rows);
});

const port = process.env.PORT || 3001;

// Initialize database and start server
async function start() {
  try {
    console.log('Initializing database...');
    await initDB();
    console.log('Database initialized successfully');
    
    app.listen(port, () => {
      console.log(`Backend running on http://localhost:${port}`);
    });
    
    // If SIMULATE env is truthy, start background simulation loop
    if (process.env.SIMULATE === 'true' || process.env.SIMULATE === '1') {
      simulateEngine.startSimulationLoop();
    }
    
    // Start persistent jobs loop
    jobsScheduler.startJobsLoop(Number(process.env.JOBS_CHECK_MS || 5000));
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

console.log('Starting server...');
start();
