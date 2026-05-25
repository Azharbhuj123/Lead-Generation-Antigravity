# Lead Generation Antigravity — Growth OS v2

Automated pipeline for discovering, scoring, and managing leads, plus a **Growth OS v2** workspace API (dashboard, outreach, offers, KPIs, content) with a **backend AI agent** for all Claude-powered actions.

## v2 API (FastAPI)

| Endpoint | Purpose |
|----------|---------|
| `GET /api/v2/workspace` | Full app state (leads + workspace tables) |
| `GET /api/v2/dashboard` | Live metrics, pipeline, priorities, sprint progress |
| `POST /api/v2/ai/run` | Backend agent (`daily_brief`, `lead_scoring`, `outreach_message`, …) |
| `POST /api/v2/outreach` | Log outreach (syncs KPIs) |
| `POST /api/v2/offers` | Add offer |
| `PATCH /api/v2/kpis/{key}` | Update KPI target/actual |
| `POST /api/v2/weekly-notes` | Save reflection |
| `POST /api/v2/content-ideas` | Add idea to bank |

Set `ANTHROPIC_API_KEY` in `backend/.env` (not in the React client).

---

## Scraping pipeline

Automated pipeline for discovering, scoring, deduplicating, and exporting AI and automation project leads from freelance and job platforms.

## What it does

On a recurring schedule (every 60 minutes), the app:

1. Opens headless browsers and searches configured keywords on each enabled platform
2. Parses job listings into structured lead records
3. Filters low-value gigs and scores each lead with rule-based logic
4. Skips duplicates using PostgreSQL (Neon)
5. Sends alerts for high-value leads (Telegram, Slack, email)
6. Appends new leads to Google Sheets and writes daily CSV/Excel exports

## Supported platforms

| Platform   | Status    | Scraper file                    |
|-----------|-----------|----------------------------------|
| RemoteOK  | Active    | `src/scrapers/remoteok_scraper.py` |
| Bark      | Active    | `src/scrapers/bark_scraper.py`     |
| Upwork, LinkedIn, etc. | Planned | Add scrapers extending `BaseScraper` |

Platform names in `src/config.py` (`PLATFORMS`) are a roadmap; only scrapers registered in `src/main.py` run.

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│  src/main.py          Scheduler + orchestration                 │
└────────────────────────────┬────────────────────────────────────┘
                             │
         ┌───────────────────┼───────────────────┐
         ▼                   ▼                   ▼
┌─────────────────┐ ┌───────────────┐ ┌─────────────────────┐
│ src/scrapers/   │ │ src/utils/    │ │ src/integrations/   │
│ Playwright bots │ │ DB + scoring  │ │ Sheets + notifier   │
└─────────────────┘ └───────────────┘ └─────────────────────┘
         │                   │                   │
         └───────────────────┴───────────────────┘
                             ▼
              data/leads.db  ·  exports/*.csv/xlsx  ·  Google Sheet
```

### Workflow (single run)

1. **Initialize** — Open SQLite (`data/leads.db`) and Google Sheets client (if `service_account.json` exists).
2. **Scrape** — For each scraper (RemoteOK, Bark):
   - Launch Chromium (Playwright + stealth)
   - For each keyword in `KEYWORDS`, fetch and parse listings
   - Run `LeadProcessor`: filter → score → category → urgency
3. **Deduplicate** — Skip leads whose URL or title already exists in the database; store new ones.
4. **Notify** — If `ai_score >= 80` or `budget_value >= 3000`, send Telegram/Slack/email (when configured).
5. **Export** — If any new leads: append to Google Sheet, write `exports/AI_Leads_YYYY_MM_DD.csv` and `.xlsx`.
6. **Cleanup** — Close browser and database connection.

## Project structure

```
Lead Generation Antigravity/
├── src/
│   ├── main.py                 # Entry point and 60-minute scheduler
│   ├── config.py               # Keywords, scoring rules, paths
│   ├── scrapers/
│   │   ├── base_scraper.py     # Shared Playwright browser helpers
│   │   ├── remoteok_scraper.py
│   │   └── bark_scraper.py
│   ├── utils/
│   │   ├── database.py         # SQLite deduplication
│   │   └── lead_processor.py   # Scoring and filtering
│   └── integrations/
│       ├── google_sheets.py    # Append rows to CRM sheet
│       └── notifier.py         # Telegram, Slack, Gmail alerts
├── data/                       # SQLite DB (created at runtime)
├── exports/                    # Daily CSV and Excel reports
├── .env                        # Secrets (create from .env.example)
├── service_account.json        # Google API credentials (you provide)
├── requirements.txt
└── README.md
```

## Prerequisites

- **Python 3.8+**
- **Chromium** for Playwright: `playwright install chromium`
- **Google Cloud service account** (optional, for Sheets sync)
- **Notification credentials** (optional, for Telegram / Slack / Gmail)

## Installation

1. Clone or open the project and create a virtual environment (recommended):

   ```bash
   python -m venv venv
   venv\Scripts\activate          # Windows
   # source venv/bin/activate     # macOS / Linux
   ```

2. Install Python dependencies:

   ```bash
   pip install -r requirements.txt
   playwright install chromium
   ```

3. Configure environment:

   ```bash
   copy .env.example .env         # Windows
   # cp .env.example .env         # macOS / Linux
   ```

   Edit `.env` with your values (see [Environment variables](#environment-variables)).

4. **Google Sheets** (optional):
   - Create a [Google Cloud service account](https://console.cloud.google.com/) with Sheets API enabled
   - Download JSON key as `service_account.json` in the project root
   - Share your target spreadsheet with the service account email (Editor)
   - Set `GOOGLE_SHEET_ID` in `.env` (from the sheet URL)
   - Ensure a worksheet tab named **Leads** exists (see `GOOGLE_SHEET_NAME` in `src/config.py`)

## Environment variables

| Variable | Required | Description |
|----------|----------|-------------|
| `DATABASE_URL` | **Yes** | Neon PostgreSQL connection string (`?sslmode=require`) |
| `API_PORT` | Optional | API port (default `8000`) |
| `CORS_ORIGINS` | Optional | Comma-separated React dev URLs |
| `GOOGLE_SHEET_ID` | For Sheets | Spreadsheet ID from the Google Sheets URL |
| `TELEGRAM_BOT_TOKEN` | Optional | Telegram bot token for alerts |
| `TELEGRAM_CHAT_ID` | Optional | Chat ID to receive messages |
| `SLACK_WEBHOOK_URL` | Optional | Incoming webhook URL for Slack |
| `GMAIL_USER` | Optional | Gmail address for SMTP |
| `GMAIL_APP_PASSWORD` | Optional | Gmail app password (not your login password) |
| `NOTIFICATION_EMAIL` | Optional | Recipient for email alerts |

If Sheets or notification variables are missing, those features are skipped with a console warning—scraping and local exports still work.

## Running the app

### API server (required for React client)

From the `backend` folder:

```bash
python -m uvicorn src.api.app:app --reload --host 0.0.0.0 --port 8000
```

Endpoints:

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/health` | Health check |
| GET | `/api/leads` | List all leads from Neon |
| POST | `/api/leads` | Create a manual lead |
| PATCH | `/api/leads/{id}` | Update lead (stage, notes, etc.) |
| DELETE | `/api/leads/{id}` | Delete lead |
| POST | `/api/scrape/run` | Start scraper in background (used by UI **Fetch leads**) |
| GET | `/api/scrape/status` | Scraper progress + results (`new_leads`, errors) |

**Fetch leads from the React UI** calls `POST /api/scrape/run`, which runs the same `run_workflow()` as `python -m src.main` (RemoteOK + Bark → Neon Postgres). By default it searches **5 keywords** per platform (`SCRAPE_UI_MAX_KEYWORDS` in `.env`). Requires Playwright:

```bash
pip install playwright
python -m playwright install chromium
```

### Scheduled scraper (optional)

From the `backend` folder:

```bash
python -m src.main
```

- Runs the full workflow **once immediately**
- Then repeats **every 60 minutes** until you stop the process (Ctrl+C)

### React client

From the `client` folder:

```bash
npm install
npm run dev
```

Vite proxies `/api` to `http://localhost:8000`. Leads load from Neon on startup.

Run from the `backend` folder so paths `exports/` and `service_account.json` resolve correctly.

## Configuration (`src/config.py`)

### Search keywords

`KEYWORDS` lists terms searched on every platform (e.g. `"AI automation"`, `"n8n"`, `"ERP development"`). Add or remove strings to match your niche.

### Lead scoring

Points are added when keywords appear in title + description:

| Signal | Points |
|--------|--------|
| AI | +20 |
| automation | +20 |
| ERP | +15 |
| CRM | +15 |
| healthcare / EMR | +10 |
| dashboard | +10 |
| long-term project | +10 |
| budget ≥ $1000 | +10 |

Score is capped at 100. Categories:

- **High Quality**: 80–100  
- **Medium**: 60–79  
- **Low**: 0–59  

### Filtering

Leads containing `LOW_VALUE_KEYWORDS` (e.g. "logo design", "data entry") are dropped before scoring.

### Notifications

`Notifier.notify_high_value()` triggers when:

- `ai_score >= 80`, or  
- `budget_value >= 3000` (from `NOTIFICATION_THRESHOLD_BUDGET`)

Most listings set `budget_value` to `0` until scrapers parse budget fields, so **score-based alerts** are the main trigger today.

### Output paths

- Database: `data/leads.db`
- CSV: `exports/AI_Leads_{date}.csv`
- Excel: `exports/AI_Leads_{date}.xlsx`

## Lead record format

Each scraped lead is a dictionary like:

```python
{
    "date_added": "2026-05-25",
    "platform": "RemoteOK",
    "title": "Senior AI Engineer",
    "company": "Acme Inc",           # RemoteOK only
    "description": "...",
    "url": "https://...",
    "budget_value": 0,
    "skills": "python, ai",
    "ai_score": 40,
    "category": "Low",
    "urgency": "Normal"
}
```

Google Sheets columns (in order): date, platform, title, budget, country, score, category, urgency, description (truncated), skills, URL, status, proposal sent, follow-up, notes.

## Adding a new platform scraper

1. Create `src/scrapers/your_platform_scraper.py` extending `BaseScraper`.
2. Implement `async def scrape(self, keyword)`:
   - Build `job_data` with at least `title`, `url`, `description`, `platform`
   - Call `LeadProcessor.filter_lead()`, then `calculate_score()`, `get_category()`, `determine_urgency()`
   - Return a list of lead dicts
3. Import the class in `src/main.py` and add it to the `scrapers` list.
4. Test with one keyword before enabling the full `KEYWORDS` list.

Use `human_delay()` and `scroll_page()` from the base class to reduce bot-detection risk.

## Dependencies

| Package | Purpose |
|---------|---------|
| playwright, playwright-stealth | Browser scraping |
| pandas, openpyxl | CSV / Excel exports |
| google-api-python-client, google-auth-* | Google Sheets |
| schedule | 60-minute job scheduler |
| requests | Telegram / Slack HTTP |
| python-dotenv | Load `.env` |

## Troubleshooting

| Issue | What to check |
|-------|----------------|
| No leads found | Site HTML may have changed—update CSS selectors in the scraper |
| Playwright errors | Run `playwright install chromium` again |
| Sheets not updating | `service_account.json` present, sheet shared with service account, `GOOGLE_SHEET_ID` set, tab named **Leads** |
| No notifications | Env vars set in `.env`; high-value threshold (score ≥ 80) met |
| `ModuleNotFoundError: src` | Run as `python -m src.main` from project root, not from inside `src/` |
| Export path errors | Ensure `exports/` is writable; run from project root |

## Customization quick reference

- **More search terms** → `KEYWORDS` in `src/config.py`
- **Stricter scoring** → `SCORING_RULES`, `SCORE_LEVELS` in `src/config.py`
- **Change schedule** → `schedule.every(60).minutes` in `src/main.py`
- **Headed browser (debug)** → `init_browser(headless=False)` in `src/main.py`

## License

Add your license here if you publish or share this repository.
