Micro-Investment MVP (round-ups) — scaffold

Run the backend and frontend locally.

Backend (in `backend`):
- Node.js + Express
- SQLite (file: `data/db.sqlite`)

Frontend (in `frontend`):
- Vite + React (simple scaffold)

Quick start

1. Install dependencies for backend and frontend:

```bash
cd "C:\Users\SOLOMAN\Web Builder\backend"
npm install
cd "C:\Users\SOLOMAN\Web Builder\frontend"
npm install
```

2. Run backend and frontend in separate terminals:

```bash
cd "C:\Users\SOLOMAN\Web Builder\backend"
npm run dev

cd "C:\Users\SOLOMAN\Web Builder\frontend"
npm run dev
```

Notes:
- This is a local scaffold with mock payment flows. Replace placeholders with Plaid/Stripe and a brokerage for production.
- See each package's README for details.
