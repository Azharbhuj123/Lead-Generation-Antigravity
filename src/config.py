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
DATABASE_PATH = "data/leads.db"

# Google Sheets Configuration
# Ensure you have service_account.json in the root directory
GOOGLE_SHEET_ID = os.getenv("GOOGLE_SHEET_ID")
GOOGLE_SHEET_NAME = "Leads"
