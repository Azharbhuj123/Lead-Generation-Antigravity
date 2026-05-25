import os
from dotenv import load_dotenv

load_dotenv()

# Search Keywords
KEYWORDS = [
    "AI automation", "workflow automation", "ERP development", "CRM automation",
    "chatbot development", "Shopify AI", "OpenAI integration", "Claude integration",
    "AI agents", "dashboard development", "healthcare software", "EMR systems",
    "automation specialist", "Zapier", "Make.com", "n8n", "API integration",
    "SaaS development", "custom software"
]

# Filtering Logic
HIGH_VALUE_KEYWORDS = [
    "AI", "automation", "ERP", "CRM", "workflow", "dashboard", "healthcare", "chatbot", "SaaS", "integrations"
]

LOW_VALUE_KEYWORDS = [
    "logo design", "simple wordpress", "virtual assistant", "data entry"
]

# Lead Scoring Logic
SCORING_RULES = {
    "AI": 20,
    "automation": 20,
    "ERP": 15,
    "CRM": 15,
    "healthcare": 10,
    "dashboard": 10,
    "long-term": 10,
    "budget_threshold": 1000,
    "budget_bonus": 10
}

# Score Levels
SCORE_LEVELS = {
    "High Quality": (80, 101),
    "Medium": (60, 79),
    "Low": (0, 59)
}

# Notification Settings
NOTIFICATION_THRESHOLD_BUDGET = 3000
CHANNELS = ["Gmail", "Telegram", "Slack"]

# Platforms
PLATFORMS = [
    "RemoteOK",
    "Remotive",
    "Arbeitnow",
    "Jobicy",
    "Bark",
    "Upwork",
    "Freelancer",
    "PeoplePerHour",
    "LinkedIn Jobs",
    "Guru",
    "Wellfound",
    "Indeed",
]

# Output Files
OUTPUT_CSV = "exports/AI_Leads_{date}.csv"
OUTPUT_XLSX = "exports/AI_Leads_{date}.xlsx"

# Neon / PostgreSQL
DATABASE_URL = os.getenv("DATABASE_URL", "").strip()


def validate_database_url(url: str | None = None) -> str:
    """Reject missing or .env.example placeholder DATABASE_URL before connecting."""
    value = (url if url is not None else DATABASE_URL).strip()
    if not value:
        raise RuntimeError(
            "DATABASE_URL is not set in backend/.env.\n"
            "1. Open https://console.neon.tech → your project → Connect\n"
            "2. Copy the PostgreSQL connection string (URI)\n"
            "3. Add to backend/.env:\n"
            "   DATABASE_URL=postgresql://user:pass@ep-xxx.region.aws.neon.tech/neondb?sslmode=require"
        )

    lower = value.lower()
    placeholder_markers = (
        "@host/",
        "@host:",
        "user:password@host",
        "password@localhost",
        "://user:password@",
    )
    if any(marker in lower for marker in placeholder_markers):
        raise RuntimeError(
            "DATABASE_URL is still the template placeholder (host name 'host' is not real).\n"
            "Replace it with your Neon connection string from:\n"
            "  https://console.neon.tech → Project → Connect → PostgreSQL\n"
            "Do not copy the line from .env.example — use your project's actual URI."
        )

    if not lower.startswith(("postgresql://", "postgres://")):
        raise RuntimeError(
            "DATABASE_URL must start with postgresql:// or postgres://"
        )

    return value

# API server
API_HOST = os.getenv("API_HOST", "0.0.0.0")
API_PORT = int(os.getenv("API_PORT", "8001"))
CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
    ).split(",")
    if origin.strip()
]

# UI-triggered scrape uses fewer keywords so the run finishes in reasonable time.
# Set to 0 in .env to search all KEYWORDS from the API button.
SCRAPE_UI_MAX_KEYWORDS = int(os.getenv("SCRAPE_UI_MAX_KEYWORDS", "5"))

# Bark uses Playwright and can add minutes; API boards finish in seconds without it.
SCRAPE_INCLUDE_BARK = os.getenv("SCRAPE_INCLUDE_BARK", "false").lower() in (
    "1",
    "true",
    "yes",
)

# Growth OS v3
APP_VERSION = "3.0.0"

JWT_SECRET = os.getenv("JWT_SECRET", "change-me-in-production-use-long-random-string")
JWT_ALGORITHM = "HS256"
JWT_EXPIRE_HOURS = int(os.getenv("JWT_EXPIRE_HOURS", "168"))
ANTHROPIC_API_KEY = os.getenv("ANTHROPIC_API_KEY")
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")
GOOGLE_API_KEY = os.getenv("GOOGLE_API_KEY")
AI_PROVIDER = os.getenv("AI_PROVIDER", "anthropic")
ANTHROPIC_MODEL = os.getenv("ANTHROPIC_MODEL", "claude-sonnet-4-20250514")
AI_MAX_TOKENS_DEFAULT = int(os.getenv("AI_MAX_TOKENS_DEFAULT", "1200"))
