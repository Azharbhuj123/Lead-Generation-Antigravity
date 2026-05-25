# Scripts

## Python virtual environment (venv)

Create the venv in `backend/venv`:

```powershell
# Option 1 — npm
npm run venv

# Option 2 — script
.\scripts\create-venv.ps1
```

Or manually:

```powershell
cd backend
python -m venv venv
```

**Activate** (PowerShell):

```powershell
.\backend\venv\Scripts\Activate.ps1
```

**Activate** (Command Prompt):

```cmd
backend\venv\Scripts\activate.bat
```

**macOS / Linux:**

```bash
python3 -m venv backend/venv
source backend/venv/bin/activate
```

After activation, `pip install -r requirements.txt` uses the venv only.

---

## Install everything (first time)

### npm (project root)

```bash
npm run setup
```

Same as `npm run install:all`. Creates `backend/venv`, installs root tools, client packages, Python deps, and Playwright Chromium.

| Command | What it does |
|---------|----------------|
| `npm run setup` | Full install (venv + everything) |
| `npm run venv` | Create `backend/venv` only |
| `npm run install:backend` | venv + `requirements.txt` + Playwright |
| `npm run install:frontend` | `client/` npm packages |

### Windows scripts

```powershell
.\scripts\install-all.ps1
```

Or double-click `scripts\install-all.bat`.

| Script | What it installs |
|--------|------------------|
| `install-backend.ps1` | Python + Playwright only |
| `install-frontend.ps1` | React client only |

After install, set `DATABASE_URL` in `backend/.env` (copy from `.env.example`).

---

## One command — both backend and frontend

### Windows (recommended)

Double-click or run from project root:

```powershell
.\scripts\start-dev.ps1
```

Or:

```cmd
scripts\start-dev.bat
```

Opens two terminals: API on port **8000**, React on **5173**.

### npm (single terminal)

From project root (first time: `npm install`):

```bash
npm run dev
```

### macOS / Linux / Git Bash

```bash
chmod +x scripts/start-dev.sh
./scripts/start-dev.sh
```

## Backend or frontend only

| Script | What it runs |
|--------|----------------|
| `start-backend.ps1` / `.bat` | FastAPI only |
| `start-frontend.ps1` / `.bat` | Vite React only |

## Prerequisites

- **Node.js** — for React and `npm run dev`
- **Python 3.8+** — for API and scrapers
- **`DATABASE_URL`** in `backend/.env` after `npm run setup`
