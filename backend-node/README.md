# Growth OS — Node.js API

Express backend on port **8002** using the **same PostgreSQL** (`DATABASE_URL` in `backend/.env`) as the Python FastAPI server on port **8001**.

## Setup

```powershell
cd backend-node
npm install
```

Ensure `backend/.env` has a valid `DATABASE_URL` and `JWT_SECRET` (same values Python uses).

## Run

```powershell
# From repo root
npm run dev:backend:node

# Or here
npm run dev
```

## Scrape & AI

Heavy jobs run via the Python bridge (`backend/src/cli/node_bridge.py`) so scraper and AI logic stay in one place. Requires `backend/venv` with Python dependencies installed (`npm run install:backend`).

## Frontend

In the app: **Settings → API backend** to switch between Python and Node. The page reloads and points API calls at `localhost:8001` or `localhost:8002`.
