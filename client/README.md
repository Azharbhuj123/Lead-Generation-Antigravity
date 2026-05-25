# HealthTech Growth OS (React)

React port of `frontend/healthtech-growth-os (1).html` — a health tech growth command center with lead pipeline, outreach, content AI, offers, and KPI tracking.

## Run locally

```bash
cd client
npm install
cp .env.example .env
# Add your Anthropic API key to .env
npm run dev
```

Open http://localhost:5173

## AI features

All AI actions (daily brief, lead scoring, outreach writer, content, offers, weekly analysis) call the Anthropic API. Set:

```
VITE_ANTHROPIC_API_KEY=your_key_here
```

in `client/.env`.

## Project structure

- `src/App.css` — design system from the original HTML
- `src/context/AppContext.jsx` — shared app state
- `src/components/panels/` — Dashboard, Leads, Outreach, Content, Offers, Tracker
- `src/services/claude.js` — Anthropic API client
