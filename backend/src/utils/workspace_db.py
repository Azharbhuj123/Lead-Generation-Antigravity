from datetime import datetime, timezone

from src.data.workspace_defaults import (
    DEFAULT_KPIS,
    DEFAULT_OFFERS,
    DEFAULT_OUTREACH,
)


def _ts_ms(dt):
    if not dt:
        return int(datetime.now(timezone.utc).timestamp() * 1000)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return int(dt.timestamp() * 1000)


class WorkspaceMixin:
    """PostgreSQL workspace tables (v2) — mixed into Database."""

    def create_workspace_tables(self):
        with self.conn.cursor() as cursor:
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS outreach_entries (
                    id SERIAL PRIMARY KEY,
                    name TEXT NOT NULL,
                    channel TEXT NOT NULL,
                    status TEXT NOT NULL DEFAULT 'Sent',
                    note TEXT DEFAULT '',
                    created_at TIMESTAMPTZ DEFAULT NOW()
                )
                """
            )
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS offers (
                    id SERIAL PRIMARY KEY,
                    name TEXT NOT NULL,
                    who TEXT DEFAULT '',
                    outcome TEXT DEFAULT '',
                    price NUMERIC DEFAULT 0,
                    type TEXT DEFAULT 'One-time',
                    featured BOOLEAN DEFAULT FALSE,
                    created_at TIMESTAMPTZ DEFAULT NOW()
                )
                """
            )
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS kpi_metrics (
                    key TEXT PRIMARY KEY,
                    target NUMERIC DEFAULT 0,
                    actual NUMERIC DEFAULT 0,
                    updated_at TIMESTAMPTZ DEFAULT NOW()
                )
                """
            )
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS weekly_notes (
                    id SERIAL PRIMARY KEY,
                    text TEXT NOT NULL,
                    created_at TIMESTAMPTZ DEFAULT NOW()
                )
                """
            )
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS content_ideas (
                    id SERIAL PRIMARY KEY,
                    text TEXT NOT NULL,
                    format TEXT DEFAULT 'LinkedIn post',
                    source TEXT DEFAULT 'custom',
                    created_at TIMESTAMPTZ DEFAULT NOW()
                )
                """
            )
        self.conn.commit()

    def seed_workspace_if_empty(self):
        with self.conn.cursor() as cursor:
            cursor.execute("SELECT COUNT(*) AS c FROM outreach_entries")
            if cursor.fetchone()["c"] == 0:
                for row in DEFAULT_OUTREACH:
                    cursor.execute(
                        """
                        INSERT INTO outreach_entries (name, channel, status, note)
                        VALUES (%s, %s, %s, %s)
                        """,
                        (row["name"], row["channel"], row["status"], row.get("note", "")),
                    )

            cursor.execute("SELECT COUNT(*) AS c FROM offers")
            if cursor.fetchone()["c"] == 0:
                for row in DEFAULT_OFFERS:
                    cursor.execute(
                        """
                        INSERT INTO offers (name, who, outcome, price, type, featured)
                        VALUES (%s, %s, %s, %s, %s, %s)
                        """,
                        (
                            row["name"],
                            row["who"],
                            row["outcome"],
                            row["price"],
                            row["type"],
                            row.get("featured", False),
                        ),
                    )

            cursor.execute("SELECT COUNT(*) AS c FROM kpi_metrics")
            if cursor.fetchone()["c"] == 0:
                for key, vals in DEFAULT_KPIS.items():
                    cursor.execute(
                        """
                        INSERT INTO kpi_metrics (key, target, actual)
                        VALUES (%s, %s, %s)
                        """,
                        (key, vals["target"], vals["actual"]),
                    )
        self.conn.commit()
        self.sync_kpi_leads_count()

    def sync_kpi_leads_count(self):
        with self.conn.cursor() as cursor:
            cursor.execute(
                "SELECT COUNT(*) AS c FROM leads WHERE review_status = 'approved'"
            )
            count = cursor.fetchone()["c"]
            cursor.execute(
                """
                INSERT INTO kpi_metrics (key, target, actual)
                VALUES ('Leads generated', 40, %s)
                ON CONFLICT (key) DO UPDATE SET actual = EXCLUDED.actual, updated_at = NOW()
                """,
                (count,),
            )
        self.conn.commit()

    def get_all_outreach(self):
        with self.conn.cursor() as cursor:
            cursor.execute(
                "SELECT * FROM outreach_entries ORDER BY created_at DESC"
            )
            rows = cursor.fetchall()
        return [
            {
                "id": r["id"],
                "name": r["name"],
                "channel": r["channel"],
                "status": r["status"],
                "note": r.get("note") or "",
                "ts": _ts_ms(r.get("created_at")),
            }
            for r in rows
        ]

    def add_outreach(self, entry):
        with self.conn.cursor() as cursor:
            cursor.execute(
                """
                INSERT INTO outreach_entries (name, channel, status, note)
                VALUES (%s, %s, %s, %s)
                RETURNING *
                """,
                (
                    entry["name"],
                    entry["channel"],
                    entry.get("status", "Sent"),
                    entry.get("note", ""),
                ),
            )
            row = cursor.fetchone()
        self.conn.commit()
        self._sync_outreach_kpis()
        return {
            "id": row["id"],
            "name": row["name"],
            "channel": row["channel"],
            "status": row["status"],
            "note": row.get("note") or "",
            "ts": _ts_ms(row.get("created_at")),
        }

    def delete_outreach(self, entry_id):
        with self.conn.cursor() as cursor:
            cursor.execute(
                "DELETE FROM outreach_entries WHERE id = %s RETURNING id",
                (entry_id,),
            )
            deleted = cursor.fetchone()
        self.conn.commit()
        if deleted:
            self._sync_outreach_kpis()
        return deleted is not None

    def _sync_outreach_kpis(self):
        outreach = self.get_all_outreach()
        sent = len(outreach)
        replies = sum(
            1
            for o in outreach
            if o["status"] in ("Replied", "Meeting booked")
        )
        demos = sum(1 for o in outreach if o["status"] == "Meeting booked")
        with self.conn.cursor() as cursor:
            for key, actual in [
                ("Outreach sent", sent),
                ("Replies received", replies),
                ("Demos booked", demos),
            ]:
                cursor.execute(
                    """
                    INSERT INTO kpi_metrics (key, target, actual)
                    VALUES (%s, COALESCE((SELECT target FROM kpi_metrics WHERE key = %s), 0), %s)
                    ON CONFLICT (key) DO UPDATE SET actual = EXCLUDED.actual, updated_at = NOW()
                    """,
                    (key, key, actual),
                )
        self.conn.commit()

    def get_all_offers(self):
        with self.conn.cursor() as cursor:
            cursor.execute("SELECT * FROM offers ORDER BY id ASC")
            rows = cursor.fetchall()
        return [
            {
                "id": r["id"],
                "name": r["name"],
                "who": r.get("who") or "",
                "outcome": r.get("outcome") or "",
                "price": float(r.get("price") or 0),
                "type": r.get("type") or "One-time",
                "featured": bool(r.get("featured")),
            }
            for r in rows
        ]

    def add_offer(self, offer):
        with self.conn.cursor() as cursor:
            cursor.execute(
                """
                INSERT INTO offers (name, who, outcome, price, type, featured)
                VALUES (%s, %s, %s, %s, %s, %s)
                RETURNING *
                """,
                (
                    offer["name"],
                    offer.get("who", ""),
                    offer.get("outcome", ""),
                    offer.get("price", 0),
                    offer.get("type", "One-time"),
                    offer.get("featured", False),
                ),
            )
            row = cursor.fetchone()
        self.conn.commit()
        r = row
        return {
            "id": r["id"],
            "name": r["name"],
            "who": r.get("who") or "",
            "outcome": r.get("outcome") or "",
            "price": float(r.get("price") or 0),
            "type": r.get("type") or "One-time",
            "featured": bool(r.get("featured")),
        }

    def delete_offer(self, offer_id):
        with self.conn.cursor() as cursor:
            cursor.execute(
                "DELETE FROM offers WHERE id = %s RETURNING id", (offer_id,)
            )
            deleted = cursor.fetchone()
        self.conn.commit()
        return deleted is not None

    def get_kpis_dict(self):
        with self.conn.cursor() as cursor:
            cursor.execute("SELECT key, target, actual FROM kpi_metrics")
            rows = cursor.fetchall()
        return {
            r["key"]: {"target": float(r["target"] or 0), "actual": float(r["actual"] or 0)}
            for r in rows
        }

    def update_kpi(self, key, target=None, actual=None):
        with self.conn.cursor() as cursor:
            cursor.execute("SELECT key FROM kpi_metrics WHERE key = %s", (key,))
            if not cursor.fetchone():
                cursor.execute(
                    "INSERT INTO kpi_metrics (key, target, actual) VALUES (%s, 0, 0)",
                    (key,),
                )
            if target is not None:
                cursor.execute(
                    "UPDATE kpi_metrics SET target = %s, updated_at = NOW() WHERE key = %s",
                    (target, key),
                )
            if actual is not None:
                cursor.execute(
                    "UPDATE kpi_metrics SET actual = %s, updated_at = NOW() WHERE key = %s",
                    (actual, key),
                )
        self.conn.commit()
        return self.get_kpis_dict().get(key, {"target": 0, "actual": 0})

    def get_weekly_notes(self):
        with self.conn.cursor() as cursor:
            cursor.execute(
                "SELECT * FROM weekly_notes ORDER BY created_at ASC"
            )
            rows = cursor.fetchall()
        return [
            {"text": r["text"], "ts": _ts_ms(r.get("created_at"))} for r in rows
        ]

    def add_weekly_note(self, text):
        with self.conn.cursor() as cursor:
            cursor.execute(
                """
                INSERT INTO weekly_notes (text) VALUES (%s) RETURNING *
                """,
                (text.strip(),),
            )
            row = cursor.fetchone()
        self.conn.commit()
        return {"text": row["text"], "ts": _ts_ms(row.get("created_at"))}

    def get_content_ideas(self):
        with self.conn.cursor() as cursor:
            cursor.execute(
                "SELECT * FROM content_ideas ORDER BY created_at DESC"
            )
            rows = cursor.fetchall()
        return [
            {
                "id": r["id"],
                "text": r["text"],
                "format": r.get("format") or "LinkedIn post",
                "source": r.get("source") or "custom",
                "ts": _ts_ms(r.get("created_at")),
            }
            for r in rows
        ]

    def add_content_ideas_batch(self, ideas, source="ai"):
        created = []
        with self.conn.cursor() as cursor:
            for idea in ideas:
                text = idea.get("text", "").strip()
                if not text:
                    continue
                fmt = idea.get("format", "LinkedIn post")
                cursor.execute(
                    """
                    INSERT INTO content_ideas (text, format, source)
                    VALUES (%s, %s, %s) RETURNING *
                    """,
                    (text, fmt, source),
                )
                row = cursor.fetchone()
                created.append(
                    {
                        "id": row["id"],
                        "text": row["text"],
                        "format": row.get("format") or "LinkedIn post",
                        "source": row.get("source") or source,
                        "ts": _ts_ms(row.get("created_at")),
                    }
                )
        self.conn.commit()
        content_count = len(self.get_content_ideas())
        self.update_kpi("Content published", actual=content_count)
        return created

    def add_content_idea(self, text, fmt="LinkedIn post"):
        return self.add_content_ideas_batch(
            [{"text": text, "format": fmt}], source="custom"
        )[0]

    def delete_content_idea(self, idea_id):
        with self.conn.cursor() as cursor:
            cursor.execute(
                "DELETE FROM content_ideas WHERE id = %s RETURNING id", (idea_id,)
            )
            deleted = cursor.fetchone()
        self.conn.commit()
        if deleted:
            content_count = len(
                [i for i in self.get_content_ideas() if i["source"] == "custom"]
            )
            self.update_kpi(
                "Content published",
                actual=len(self.get_content_ideas()),
            )
        return deleted is not None

    def get_workspace_snapshot(self):
        leads = self.get_all_leads()
        outreach = self.get_all_outreach()
        ideas = self.get_content_ideas()
        return {
            "leads": leads,
            "outreach": outreach,
            "offers": self.get_all_offers(),
            "kpis": self.get_kpis_dict(),
            "weeklyNotes": self.get_weekly_notes(),
            "customContent": [
                {"text": i["text"], "format": i["format"]}
                for i in ideas
                if i["source"] == "custom"
            ],
            "aiIdeas": [
                {"text": i["text"], "format": i["format"]}
                for i in ideas
                if i["source"] == "ai"
            ],
            "contentIdeas": ideas,
        }
