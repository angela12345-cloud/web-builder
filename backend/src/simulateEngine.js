import db from './db.js';
import { v4 as uuidv4 } from 'uuid';

/**
 * Apply earnings to all wallets with invested > 0.
 * percent: number (e.g. 1 = 1%)
 * Returns summary { creditedCount, totalGains }
 */
export function applyEarnings(percent = 0.1) {
  const rows = db.prepare('SELECT user_id,invested FROM wallets WHERE invested > 0').all();
  const now = new Date().toISOString();
  let creditedCount = 0;
  let totalGains = 0;
  for (const r of rows) {
    const gain = Math.floor(r.invested * (percent / 100));
    if (gain === 0) continue;
    db.prepare('UPDATE wallets SET invested = invested + ? WHERE user_id = ?').run(gain, r.user_id);
    const txId = uuidv4();
    db.prepare('INSERT INTO transactions (id,user_id,amount,type,created_at) VALUES (?,?,?,?,?)')
      .run(txId, r.user_id, gain, 'earning', now);
    creditedCount += 1;
    totalGains += gain;
  }
  return { creditedCount, totalGains };
}

let _intervalId = null;

export function startSimulationLoop(options = {}) {
  const intervalMs = Number(process.env.SIMULATE_INTERVAL_MS || options.intervalMs || 60_000);
  const percent = Number(process.env.SIMULATE_PERCENT || options.percent || 0.1);
  if (_intervalId) return;
  console.log(`Simulation engine starting: every ${intervalMs}ms, percent=${percent}% per run`);
  _intervalId = setInterval(() => {
    try {
      const res = applyEarnings(percent);
      if (res.creditedCount > 0) console.log(`Simulation: applied earnings to ${res.creditedCount} wallets, total gain ${res.totalGains} cents`);
    } catch (e) {
      console.error('Simulation error', e);
    }
  }, intervalMs);
}

export function stopSimulationLoop(){
  if (_intervalId) {
    clearInterval(_intervalId);
    _intervalId = null;
  }
}

export default { applyEarnings, startSimulationLoop, stopSimulationLoop };
