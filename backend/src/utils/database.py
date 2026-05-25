from datetime import datetime, timezone

import psycopg2
from psycopg2.extras import RealDictCursor

from src.config import validate_database_url
from src.utils.settings_db import SettingsMixin
from src.utils.workspace_db import WorkspaceMixin


def _row_to_api(row):
    date_added = row.get("date_added")
    if date_added:
        if date_added.tzinfo is None:
            date_added = date_added.replace(tzinfo=timezone.utc)
        added_ms = int(date_added.timestamp() * 1000)
    else:
        added_ms = int(datetime.now(timezone.utc).timestamp() * 1000)

    return {
        "id": row["id"],
        "name": row.get("name") or row.get("title") or "Untitled",
        "role": row.get("role") or row.get("platform") or "—",
        "stage": row.get("stage") or "New",
        "value": float(row.get("value") or 0),
        "notes": row.get("notes") or "",
        "added": added_ms,
        "url": row.get("url"),
        "platform": row.get("platform"),
        "title": row.get("title"),
        "company": row.get("company"),
        "description": row.get("description"),
        "ai_score": row.get("ai_score") or 0,
        "category": row.get("category"),
        "urgency": row.get("urgency"),
        "skills": row.get("skills"),
    }


class Database(SettingsMixin, WorkspaceMixin):
    def __init__(self):
        dsn = validate_database_url()
        try:
            self.conn = psycopg2.connect(dsn, cursor_factory=RealDictCursor)
        except psycopg2.OperationalError as e:
            hint = str(e).strip()
            if "host" in hint.lower() and "translate" in hint.lower():
                raise RuntimeError(
                    "Could not connect to PostgreSQL — DATABASE_URL looks invalid.\n"
                    "Use your real Neon URI from https://console.neon.tech (Connect tab),\n"
                    "not the @host placeholder from .env.example."
                ) from e
            raise RuntimeError(f"PostgreSQL connection failed: {hint}") from e
        self.create_tables()
        self.create_workspace_tables()
        self.create_settings_tables()
        self.seed_workspace_if_empty()
        self.seed_settings_from_env()

    def create_tables(self):
        with self.conn.cursor() as cursor:
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS leads (
                    id SERIAL PRIMARY KEY,
                    url TEXT UNIQUE,
                    title TEXT NOT NULL,
                    name TEXT,
                    platform TEXT,
                    company TEXT,
                    description TEXT,
                    role TEXT DEFAULT '',
                    stage TEXT DEFAULT 'New',
                    value NUMERIC DEFAULT 0,
                    notes TEXT DEFAULT '',
                    ai_score INTEGER DEFAULT 0,
                    category TEXT,
                    urgency TEXT,
                    skills TEXT,
                    date_added TIMESTAMPTZ DEFAULT NOW(),
                    updated_at TIMESTAMPTZ DEFAULT NOW()
                )
                """
            )
            cursor.execute(
                "CREATE INDEX IF NOT EXISTS idx_leads_stage ON leads(stage)"
            )
            cursor.execute(
                "CREATE INDEX IF NOT EXISTS idx_leads_platform ON leads(platform)"
            )
        self.conn.commit()

    def is_duplicate(self, url, title):
        with self.conn.cursor() as cursor:
            if url:
                cursor.execute("SELECT id FROM leads WHERE url = %s", (url,))
                if cursor.fetchone():
                    return True
            if title:
                cursor.execute("SELECT id FROM leads WHERE title = %s", (title,))
                if cursor.fetchone():
                    return True
        return False

    def add_lead(self, lead_data):
        with self.conn.cursor() as cursor:
            cursor.execute(
                """
                INSERT INTO leads (
                    url, title, name, platform, company, description,
                    role, stage, value, notes, ai_score, category, urgency, skills
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                RETURNING *
                """,
                (
                    lead_data.get("url"),
                    lead_data.get("title") or lead_data.get("name") or "Untitled",
                    lead_data.get("name")
                    or lead_data.get("company")
                    or lead_data.get("title"),
                    lead_data.get("platform"),
                    lead_data.get("company"),
                    lead_data.get("description"),
                    lead_data.get("role", ""),
                    lead_data.get("stage", "New"),
                    lead_data.get("value", 0),
                    lead_data.get("notes", ""),
                    lead_data.get("ai_score", 0),
                    lead_data.get("category"),
                    lead_data.get("urgency"),
                    lead_data.get("skills"),
                ),
            )
            row = cursor.fetchone()
        self.conn.commit()
        self.sync_kpi_leads_count()
        return _row_to_api(row)

    def get_all_leads(self):
        with self.conn.cursor() as cursor:
            cursor.execute(
                "SELECT * FROM leads ORDER BY date_added DESC"
            )
            rows = cursor.fetchall()
        return [_row_to_api(row) for row in rows]

    def get_lead(self, lead_id):
        with self.conn.cursor() as cursor:
            cursor.execute("SELECT * FROM leads WHERE id = %s", (lead_id,))
            row = cursor.fetchone()
        return _row_to_api(row) if row else None

    def update_lead(self, lead_id, updates):
        allowed = {
            "name",
            "role",
            "stage",
            "value",
            "notes",
            "title",
            "platform",
            "company",
            "description",
            "ai_score",
            "category",
            "urgency",
            "skills",
            "url",
        }
        fields = {k: v for k, v in updates.items() if k in allowed}
        if not fields:
            return self.get_lead(lead_id)

        set_clause = ", ".join(f"{key} = %s" for key in fields)
        values = list(fields.values()) + [lead_id]

        with self.conn.cursor() as cursor:
            cursor.execute(
                f"""
                UPDATE leads
                SET {set_clause}, updated_at = NOW()
                WHERE id = %s
                RETURNING *
                """,
                values,
            )
            row = cursor.fetchone()
        self.conn.commit()
        if row:
            self.sync_kpi_leads_count()
        return _row_to_api(row) if row else None

    def delete_lead(self, lead_id):
        with self.conn.cursor() as cursor:
            cursor.execute(
                "DELETE FROM leads WHERE id = %s RETURNING id", (lead_id,)
            )
            deleted = cursor.fetchone()
        self.conn.commit()
        if deleted:
            self.sync_kpi_leads_count()
        return deleted is not None

    def close(self):
        if self.conn and not self.conn.closed:
            self.conn.close()
