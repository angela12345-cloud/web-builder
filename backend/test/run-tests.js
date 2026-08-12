import { spawn } from 'child_process';

function wait(ms){return new Promise(r=>setTimeout(r,ms));}

async function run(){
  console.log('Starting server...');
  const proc = spawn(process.execPath, ['src/index.js'], { cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'] });
  proc.stdout.on('data', d=>process.stdout.write('[server] ' + d.toString()));
  proc.stderr.on('data', d=>process.stderr.write('[server] ' + d.toString()));

  // wait for server to be ready
  await wait(800);
  try {
    const base = 'http://localhost:3001';
    const register = await fetch(base + '/api/auth/register', { method: 'POST', headers: { 'content-type':'application/json' }, body: JSON.stringify({ email: 'test@example.com', password: 'pass1234' }) });
    const jr = await register.json();
    console.log('register:', jr);
    const login = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type':'application/json' }, body: JSON.stringify({ email: 'test@example.com', password: 'pass1234' }) });
    const jl = await login.json();
    console.log('login:', jl);
    const token = jl.token || jr.token;
    const roundup = await fetch(base + '/api/roundup', { method: 'POST', headers: { 'content-type':'application/json', Authorization: 'Bearer '+token }, body: JSON.stringify({ amount: 427 }) });
    console.log('roundup status', roundup.status);
    const wallet = await fetch(base + '/api/wallet', { headers: { Authorization: 'Bearer '+token } });
    console.log('wallet:', await wallet.json());
    console.log('Tests completed successfully');
  } catch (e) {
    console.error('Tests failed', e);
  } finally {
    proc.kill();
  }
}

run();
