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
    "Bark", "Upwork", "Freelancer", "PeoplePerHour", "LinkedIn Jobs", 
    "Guru", "Wellfound", "RemoteOK", "Indeed"
]

# Output Files
OUTPUT_CSV = "exports/AI_Leads_{date}.csv"
OUTPUT_XLSX = "exports/AI_Leads_{date}.xlsx"

# Neon / PostgreSQL
DATABASE_URL = os.getenv("DATABASE_URL")

# API server
API_HOST = os.getenv("API_HOST", "0.0.0.0")
API_PORT = int(os.getenv("API_PORT", "8000"))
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

# Google Sheets Configuration
# Ensure you have service_account.json in the root directory
GOOGLE_SHEET_ID = os.getenv("GOOGLE_SHEET_ID")
GOOGLE_SHEET_NAME = "Leads"

# Growth OS v2
APP_VERSION = "2.0.0"
ANTHROPIC_API_KEY = os.getenv("ANTHROPIC_API_KEY")
ANTHROPIC_MODEL = os.getenv("ANTHROPIC_MODEL", "claude-sonnet-4-20250514")
AI_MAX_TOKENS_DEFAULT = int(os.getenv("AI_MAX_TOKENS_DEFAULT", "1200"))
