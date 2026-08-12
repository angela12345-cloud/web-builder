Backend README

Run locally:

```bash
cd "C:\Users\SOLOMAN\Web Builder\backend"
npm install
npm run dev
```

Endpoints:
- POST /api/auth/register { email, password }
- POST /api/auth/login { email, password }
- GET /api/users/me
- POST /api/roundup { amount }
- GET /api/wallet
- POST /api/invest { amount }
- POST /api/admin/simulate-earnings { percent }

Additional endpoints (KYC, auto-invest, withdraw):
- POST /api/kyc/submit { fullName, ssnLast4 }
- POST /api/wallet/auto-invest { enabled: true }
- POST /api/wallet/withdraw { amount }

Integrations:
- `src/integrations/stripe.js` and `src/integrations/plaid.js` are placeholders for production SDKs.

Run tests:

```bash
npm run test
```

Simulation engine
-----------------
You can run a background simulation engine that periodically credits earnings to invested balances.

Environment variables:
- `SIMULATE=true` — enable background simulation loop when starting the server.
- `SIMULATE_INTERVAL_MS` — loop interval in milliseconds (default 60000).
- `SIMULATE_PERCENT` — percent applied per run (default 0.1 = 0.1%).

Example (PowerShell):

```powershell
$env:SIMULATE = 'true'
node src/index.js
```

Or set env vars in your `.env` file when using `dotenv`.
Job persistence & API
---------------------
You can create persistent scheduled jobs which will run in the background and credit earnings periodically.

Endpoints (admin only - `admin@example.com`):
- POST `/api/admin/jobs` { name, interval_seconds, percent } — create job
- GET `/api/admin/jobs` — list jobs
- POST `/api/admin/jobs/:id/run` — trigger job now
- GET `/api/admin/transactions` — list earning transactions across users

Jobs are stored in the `jobs` table and the server checks due jobs every `JOBS_CHECK_MS` milliseconds (default 5000ms).



Notes:
- Amounts are in cents (integer).
- Replace mock auth and storage with production services for real app.
