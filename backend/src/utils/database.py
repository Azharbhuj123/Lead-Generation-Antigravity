from datetime import datetime, timedelta, timezone

import psycopg2
from psycopg2.extras import RealDictCursor

from src.config import validate_database_url
from src.utils.settings_db import SettingsMixin
from src.utils.tenancy_db import bootstrap_tenancy_schema
from src.utils.text_clean import html_to_plain_text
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
        "notes": html_to_plain_text(row.get("notes"), max_length=2000),
        "added": added_ms,
        "url": row.get("url"),
        "platform": row.get("platform"),
        "title": row.get("title"),
        "company": row.get("company"),
        "description": html_to_plain_text(row.get("description"), max_length=4000),
        "ai_score": row.get("ai_score") or 0,
        "category": row.get("category"),
        "urgency": row.get("urgency"),
        "skills": row.get("skills"),
        "budget_value": float(row.get("budget_value") or row.get("value") or 0),
        "country": row.get("country") or "Remote",
        "proposal_sent": row.get("proposal_sent") or "No",
        "follow_up": row.get("follow_up") or "",
        "date_added": date_added.isoformat() if date_added else None,
        "review_status": row.get("review_status") or "approved",
        "deleted_at": (
            row["deleted_at"].isoformat()
            if row.get("deleted_at")
            else None
        ),
    }


REVIEW_PENDING = "pending"
REVIEW_APPROVED = "approved"
REVIEW_DELETED = "deleted"


class Database(SettingsMixin, WorkspaceMixin):
    def __init__(self, workspace_id: int, *, seed: bool = False):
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
        bootstrap_tenancy_schema()
        self.workspace_id = int(workspace_id)
        self.create_tables()
        self.create_workspace_tables()
        self.create_settings_tables()
        if seed:
            self.seed_workspace_if_empty()
            self.seed_settings_from_env()

    @classmethod
    def purge_all_deleted_leads(cls) -> int:
        """Purge soft-deleted leads older than 24h (all workspaces)."""
        dsn = validate_database_url()
        bootstrap_tenancy_schema()
        conn = psycopg2.connect(dsn, cursor_factory=RealDictCursor)
        cutoff = datetime.now(timezone.utc) - timedelta(hours=24)
        with conn.cursor() as cursor:
            cursor.execute(
                """
                DELETE FROM leads
                WHERE review_status = %s
                  AND deleted_at IS NOT NULL
                  AND deleted_at < %s
                RETURNING id, workspace_id
                """,
                (REVIEW_DELETED, cutoff),
            )
            removed = cursor.fetchall()
        conn.commit()
        conn.close()
        return len(removed)

    def create_tables(self):
        with self.conn.cursor() as cursor:
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS leads (
                    id SERIAL PRIMARY KEY,
                    workspace_id INTEGER,
                    url TEXT,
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
        self._migrate_leads_columns()

    def _migrate_leads_columns(self):
        """Add CRM columns formerly stored only in Google Sheets."""
        columns = [
            ("budget_value", "NUMERIC DEFAULT 0"),
            ("country", "TEXT DEFAULT 'Remote'"),
            ("proposal_sent", "TEXT DEFAULT 'No'"),
            ("follow_up", "TEXT DEFAULT ''"),
            ("review_status", "TEXT DEFAULT 'approved'"),
            ("deleted_at", "TIMESTAMPTZ"),
        ]
        with self.conn.cursor() as cursor:
            for name, typedef in columns:
                cursor.execute(
                    f"ALTER TABLE leads ADD COLUMN IF NOT EXISTS {name} {typedef}"
                )
            cursor.execute(
                """
                UPDATE leads
                SET review_status = 'approved'
                WHERE review_status IS NULL OR review_status = ''
                """
            )
            cursor.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_leads_review_status
                ON leads(review_status)
                """
            )
        self.conn.commit()
        self.purge_expired_deleted()

    def purge_expired_deleted(self) -> int:
        """Permanently remove leads in deleted state for more than 24 hours."""
        cutoff = datetime.now(timezone.utc) - timedelta(hours=24)
        with self.conn.cursor() as cursor:
            cursor.execute(
                """
                DELETE FROM leads
                WHERE workspace_id = %s
                  AND review_status = %s
                  AND deleted_at IS NOT NULL
                  AND deleted_at < %s
                RETURNING id
                """,
                (self.workspace_id, REVIEW_DELETED, cutoff),
            )
            removed = cursor.fetchall()
        self.conn.commit()
        if removed:
            self.sync_kpi_leads_count()
        return len(removed)

    def get_active_duplicate_keys(self) -> tuple[set[str], set[str]]:
        """Load existing pending/approved URLs and titles once per scrape run."""
        active = (REVIEW_PENDING, REVIEW_APPROVED)
        urls: set[str] = set()
        titles: set[str] = set()
        with self.conn.cursor() as cursor:
            cursor.execute(
                """
                SELECT url, title FROM leads
                WHERE workspace_id = %s AND review_status = ANY(%s)
                """,
                (self.workspace_id, list(active)),
            )
            for row in cursor.fetchall():
                if row[0]:
                    urls.add(row[0])
                if row[1]:
                    titles.add(row[1])
        return urls, titles

    def is_duplicate(self, url, title):
        active = (REVIEW_PENDING, REVIEW_APPROVED)
        with self.conn.cursor() as cursor:
            if url:
                cursor.execute(
                    """
                    SELECT id FROM leads
                    WHERE workspace_id = %s AND url = %s AND review_status = ANY(%s)
                    """,
                    (self.workspace_id, url, list(active)),
                )
                if cursor.fetchone():
                    return True
            if title:
                cursor.execute(
                    """
                    SELECT id FROM leads
                    WHERE workspace_id = %s AND title = %s AND review_status = ANY(%s)
                    """,
                    (self.workspace_id, title, list(active)),
                )
                if cursor.fetchone():
                    return True
        return False

    @staticmethod
    def is_duplicate_in_sets(
        url: str | None,
        title: str | None,
        known_urls: set[str],
        known_titles: set[str],
    ) -> bool:
        if url and url in known_urls:
            return True
        if title and title in known_titles:
            return True
        return False

    def _insert_lead_row(self, cursor, lead_data: dict):
        cursor.execute(
            """
            INSERT INTO leads (
                workspace_id, url, title, name, platform, company, description,
                role, stage, value, notes, ai_score, category, urgency, skills,
                budget_value, country, proposal_sent, follow_up, review_status
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            RETURNING *
            """,
            (
                self.workspace_id,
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
                lead_data.get("value")
                or lead_data.get("budget_value")
                or 0,
                lead_data.get("notes", ""),
                lead_data.get("ai_score", 0),
                lead_data.get("category"),
                lead_data.get("urgency"),
                lead_data.get("skills"),
                lead_data.get("budget_value")
                or lead_data.get("value")
                or 0,
                lead_data.get("country") or "Remote",
                lead_data.get("proposal_sent") or "No",
                lead_data.get("follow_up") or "",
                lead_data.get("review_status") or REVIEW_APPROVED,
            ),
        )
        return cursor.fetchone()

    def add_lead(self, lead_data, *, sync_kpi: bool = True):
        with self.conn.cursor() as cursor:
            row = self._insert_lead_row(cursor, lead_data)
        self.conn.commit()
        if sync_kpi:
            self.sync_kpi_leads_count()
        return _row_to_api(row)

    def add_leads_batch(self, leads_data: list[dict]) -> list[dict]:
        """Insert many leads in one transaction (much faster than repeated commits)."""
        if not leads_data:
            return []
        saved: list[dict] = []
        with self.conn.cursor() as cursor:
            for lead_data in leads_data:
                row = self._insert_lead_row(cursor, lead_data)
                saved.append(_row_to_api(row))
        self.conn.commit()
        self.sync_kpi_leads_count()
        return saved

    def get_all_leads(self, review_status: str | None = None):
        self.purge_expired_deleted()
        query = "SELECT * FROM leads WHERE workspace_id = %s"
        params: list = [self.workspace_id]
        if review_status:
            query += " AND review_status = %s"
            params.append(review_status)
        query += " ORDER BY date_added DESC"
        with self.conn.cursor() as cursor:
            cursor.execute(query, params)
            rows = cursor.fetchall()
        return [_row_to_api(row) for row in rows]

    def get_leads_by_ids(self, lead_ids: list[int]):
        if not lead_ids:
            return []
        with self.conn.cursor() as cursor:
            cursor.execute(
                """
                SELECT * FROM leads
                WHERE workspace_id = %s AND id = ANY(%s)
                ORDER BY date_added DESC
                """,
                (self.workspace_id, lead_ids),
            )
            rows = cursor.fetchall()
        return [_row_to_api(row) for row in rows]

    def approve_leads(self, lead_ids: list[int]) -> list[dict]:
        if not lead_ids:
            return []
        with self.conn.cursor() as cursor:
            cursor.execute(
                """
                UPDATE leads
                SET review_status = %s,
                    deleted_at = NULL,
                    updated_at = NOW()
                WHERE workspace_id = %s AND id = ANY(%s) AND review_status = %s
                RETURNING *
                """,
                (REVIEW_APPROVED, self.workspace_id, lead_ids, REVIEW_PENDING),
            )
            rows = cursor.fetchall()
        self.conn.commit()
        if rows:
            self.sync_kpi_leads_count()
        return [_row_to_api(row) for row in rows]

    def get_lead(self, lead_id):
        with self.conn.cursor() as cursor:
            cursor.execute(
                "SELECT * FROM leads WHERE workspace_id = %s AND id = %s",
                (self.workspace_id, lead_id),
            )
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
            "budget_value",
            "country",
            "proposal_sent",
            "follow_up",
        }
        fields = {k: v for k, v in updates.items() if k in allowed}
        if not fields:
            return self.get_lead(lead_id)

        set_clause = ", ".join(f"{key} = %s" for key in fields)
        values = list(fields.values()) + [self.workspace_id, lead_id]

        with self.conn.cursor() as cursor:
            cursor.execute(
                f"""
                UPDATE leads
                SET {set_clause}, updated_at = NOW()
                WHERE workspace_id = %s AND id = %s
                RETURNING *
                """,
                values,
            )
            row = cursor.fetchone()
        self.conn.commit()
        if row:
            self.sync_kpi_leads_count()
        return _row_to_api(row) if row else None

    def delete_lead(self, lead_id, permanent: bool = False):
        if permanent:
            with self.conn.cursor() as cursor:
                cursor.execute(
                    """
                    DELETE FROM leads
                    WHERE workspace_id = %s AND id = %s RETURNING id
                    """,
                    (self.workspace_id, lead_id),
                )
                deleted = cursor.fetchone()
            self.conn.commit()
            if deleted:
                self.sync_kpi_leads_count()
            return deleted is not None

        with self.conn.cursor() as cursor:
            cursor.execute(
                """
                UPDATE leads
                SET review_status = %s,
                    deleted_at = NOW(),
                    updated_at = NOW()
                WHERE workspace_id = %s AND id = %s AND review_status != %s
                RETURNING id
                """,
                (REVIEW_DELETED, self.workspace_id, lead_id, REVIEW_DELETED),
            )
            deleted = cursor.fetchone()
        self.conn.commit()
        if deleted:
            self.sync_kpi_leads_count()
        return deleted is not None

    def restore_lead(self, lead_id: int) -> dict | None:
        with self.conn.cursor() as cursor:
            cursor.execute(
                """
                UPDATE leads
                SET review_status = %s,
                    deleted_at = NULL,
                    updated_at = NOW()
                WHERE workspace_id = %s AND id = %s AND review_status = %s
                RETURNING *
                """,
                (REVIEW_APPROVED, self.workspace_id, lead_id, REVIEW_DELETED),
            )
            row = cursor.fetchone()
        self.conn.commit()
        if row:
            self.sync_kpi_leads_count()
        return _row_to_api(row) if row else None

    def close(self):
        if self.conn and not self.conn.closed:
            self.conn.close()
