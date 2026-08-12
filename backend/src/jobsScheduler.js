import db from './db.js';
import { v4 as uuidv4 } from 'uuid';
import simulateEngine from './simulateEngine.js';

export function createJob({ name, interval_seconds, percent }) {
  const id = uuidv4();
  const now = new Date();
  const next = new Date(now.getTime() + (interval_seconds * 1000));
  db.prepare('INSERT INTO jobs (id,name,interval_seconds,percent,last_run,next_run,enabled) VALUES (?,?,?,?,?,?,?)')
    .run(id, name, interval_seconds, percent, null, next.toISOString(), 1);
  return { id, name, interval_seconds, percent, next_run: next.toISOString(), enabled: 1 };
}

export function listJobs() {
  return db.prepare('SELECT * FROM jobs').all();
}

export function getJob(id) {
  return db.prepare('SELECT * FROM jobs WHERE id = ?').get(id);
}

export function runJobNow(id) {
  const job = getJob(id);
  if (!job) throw new Error('job not found');
  const out = simulateEngine.applyEarnings(job.percent);
  const now = new Date().toISOString();
  const next = new Date(Date.now() + job.interval_seconds * 1000).toISOString();
  db.prepare('UPDATE jobs SET last_run = ?, next_run = ? WHERE id = ?').run(now, next, id);
  return { job, out };
}

let _interval = null;
export function startJobsLoop(checkIntervalMs = 5000) {
  if (_interval) return;
  _interval = setInterval(() => {
    try {
      const now = new Date();
      const due = db.prepare('SELECT * FROM jobs WHERE enabled = 1 AND next_run <= ?').all(now.toISOString());
      for (const j of due) {
        try {
          const res = runJobNow(j.id);
          console.log('Job ran:', j.name, res.out);
        } catch (e) {
          console.error('Job run error', e);
        }
      }
    } catch (e) {
      console.error('Jobs loop error', e);
    }
  }, checkIntervalMs);
}

export function stopJobsLoop(){ if (_interval) clearInterval(_interval); _interval = null; }

export default { createJob, listJobs, getJob, runJobNow, startJobsLoop, stopJobsLoop };
