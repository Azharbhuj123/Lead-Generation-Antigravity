# Growth OS — Node.js API

Express backend on port **8002** using its own code and config from `backend-node/` only.

## Setup

```powershell
cd backend-node
npm install
copy .env.example .env
```

Edit `backend-node/.env` and set:
- `DATABASE_URL` (Neon/PostgreSQL URI)
- `JWT_SECRET`
- optional AI keys (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GOOGLE_API_KEY`)

## Run

```powershell
# From repo root
npm run dev:backend:node

# Or here
npm run dev
```

## Features

- Auth + workspaces
- Leads CRUD + review states
- Scrape (RemoteOK, Remotive, Arbeitnow, Jobicy) in pure Node
- AI actions in pure Node (Anthropic/OpenAI/Google)

## Frontend switching

In app: **Settings → API backend** to switch Python/Node.  
Node endpoint: `http://localhost:8002/api`
