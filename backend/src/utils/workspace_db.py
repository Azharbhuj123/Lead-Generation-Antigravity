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
    """PostgreSQL workspace tables (v2) — scoped per workspace_id."""

    def create_workspace_tables(self):
        with self.conn.cursor() as cursor:
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS outreach_entries (
                    id SERIAL PRIMARY KEY,
                    workspace_id INTEGER,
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
                    workspace_id INTEGER,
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
                    workspace_id INTEGER,
                    key TEXT NOT NULL,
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
                    workspace_id INTEGER,
                    text TEXT NOT NULL,
                    created_at TIMESTAMPTZ DEFAULT NOW()
                )
                """
            )
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS content_ideas (
                    id SERIAL PRIMARY KEY,
                    workspace_id INTEGER,
                    text TEXT NOT NULL,
                    format TEXT DEFAULT 'LinkedIn post',
                    source TEXT DEFAULT 'custom',
                    created_at TIMESTAMPTZ DEFAULT NOW()
                )
                """
            )
        self.conn.commit()

    def seed_workspace_if_empty(self):
        ws = self.workspace_id
        with self.conn.cursor() as cursor:
            cursor.execute(
                "SELECT COUNT(*) AS c FROM outreach_entries WHERE workspace_id = %s",
                (ws,),
            )
            if cursor.fetchone()["c"] == 0:
                for row in DEFAULT_OUTREACH:
                    cursor.execute(
                        """
                        INSERT INTO outreach_entries (workspace_id, name, channel, status, note)
                        VALUES (%s, %s, %s, %s, %s)
                        """,
                        (
                            ws,
                            row["name"],
                            row["channel"],
                            row["status"],
                            row.get("note", ""),
                        ),
                    )

            cursor.execute(
                "SELECT COUNT(*) AS c FROM offers WHERE workspace_id = %s",
                (ws,),
            )
            if cursor.fetchone()["c"] == 0:
                for row in DEFAULT_OFFERS:
                    cursor.execute(
                        """
                        INSERT INTO offers (workspace_id, name, who, outcome, price, type, featured)
                        VALUES (%s, %s, %s, %s, %s, %s, %s)
                        """,
                        (
                            ws,
                            row["name"],
                            row["who"],
                            row["outcome"],
                            row["price"],
                            row["type"],
                            row.get("featured", False),
                        ),
                    )

            cursor.execute(
                "SELECT COUNT(*) AS c FROM kpi_metrics WHERE workspace_id = %s",
                (ws,),
            )
            if cursor.fetchone()["c"] == 0:
                for key, vals in DEFAULT_KPIS.items():
                    cursor.execute(
                        """
                        INSERT INTO kpi_metrics (workspace_id, key, target, actual)
                        VALUES (%s, %s, %s, %s)
                        ON CONFLICT (workspace_id, key) DO NOTHING
                        """,
                        (ws, key, vals["target"], vals["actual"]),
                    )
        self.conn.commit()
        self.sync_kpi_leads_count()

    def sync_kpi_leads_count(self):
        ws = self.workspace_id
        with self.conn.cursor() as cursor:
            cursor.execute(
                """
                SELECT COUNT(*) AS c FROM leads
                WHERE workspace_id = %s AND review_status = 'approved'
                """,
                (ws,),
            )
            count = cursor.fetchone()["c"]
            cursor.execute(
                """
                INSERT INTO kpi_metrics (workspace_id, key, target, actual)
                VALUES (%s, 'Leads generated', 40, %s)
                ON CONFLICT (workspace_id, key) DO UPDATE
                SET actual = EXCLUDED.actual, updated_at = NOW()
                """,
                (ws, count),
            )
        self.conn.commit()

    def get_all_outreach(self):
        with self.conn.cursor() as cursor:
            cursor.execute(
                """
                SELECT * FROM outreach_entries
                WHERE workspace_id = %s
                ORDER BY created_at DESC
                """,
                (self.workspace_id,),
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
                INSERT INTO outreach_entries (workspace_id, name, channel, status, note)
                VALUES (%s, %s, %s, %s, %s)
                RETURNING *
                """,
                (
                    self.workspace_id,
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

    def update_outreach(self, entry_id, updates=None):
        updates = updates or {}
        fields = []
        params = []
        for key in ("name", "channel", "status", "note"):
            if key in updates and updates[key] is not None:
                fields.append(f"{key} = %s")
                params.append(updates[key])
        if not fields:
            return None
        params.extend([self.workspace_id, entry_id])
        with self.conn.cursor() as cursor:
            cursor.execute(
                f"""
                UPDATE outreach_entries SET {", ".join(fields)}
                WHERE workspace_id = %s AND id = %s
                RETURNING *
                """,
                params,
            )
            row = cursor.fetchone()
        self.conn.commit()
        if not row:
            return None
        if "status" in updates:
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
                """
                DELETE FROM outreach_entries
                WHERE workspace_id = %s AND id = %s
                RETURNING id
                """,
                (self.workspace_id, entry_id),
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
        ws = self.workspace_id
        with self.conn.cursor() as cursor:
            for key, actual in [
                ("Outreach sent", sent),
                ("Replies received", replies),
                ("Demos booked", demos),
            ]:
                cursor.execute(
                    """
                    INSERT INTO kpi_metrics (workspace_id, key, target, actual)
                    VALUES (
                        %s, %s,
                        COALESCE(
                            (SELECT target FROM kpi_metrics
                             WHERE workspace_id = %s AND key = %s),
                            0
                        ),
                        %s
                    )
                    ON CONFLICT (workspace_id, key) DO UPDATE
                    SET actual = EXCLUDED.actual, updated_at = NOW()
                    """,
                    (ws, key, ws, key, actual),
                )
        self.conn.commit()

    def get_all_offers(self):
        with self.conn.cursor() as cursor:
            cursor.execute(
                "SELECT * FROM offers WHERE workspace_id = %s ORDER BY id ASC",
                (self.workspace_id,),
            )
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
                INSERT INTO offers (workspace_id, name, who, outcome, price, type, featured)
                VALUES (%s, %s, %s, %s, %s, %s, %s)
                RETURNING *
                """,
                (
                    self.workspace_id,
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
                """
                DELETE FROM offers
                WHERE workspace_id = %s AND id = %s
                RETURNING id
                """,
                (self.workspace_id, offer_id),
            )
            deleted = cursor.fetchone()
        self.conn.commit()
        return deleted is not None

    def get_kpis_dict(self):
        with self.conn.cursor() as cursor:
            cursor.execute(
                "SELECT key, target, actual FROM kpi_metrics WHERE workspace_id = %s",
                (self.workspace_id,),
            )
            rows = cursor.fetchall()
        return {
            r["key"]: {"target": float(r["target"] or 0), "actual": float(r["actual"] or 0)}
            for r in rows
        }

    def update_kpi(self, key, target=None, actual=None):
        ws = self.workspace_id
        with self.conn.cursor() as cursor:
            cursor.execute(
                "SELECT key FROM kpi_metrics WHERE workspace_id = %s AND key = %s",
                (ws, key),
            )
            if not cursor.fetchone():
                cursor.execute(
                    """
                    INSERT INTO kpi_metrics (workspace_id, key, target, actual)
                    VALUES (%s, %s, 0, 0)
                    """,
                    (ws, key),
                )
            if target is not None:
                cursor.execute(
                    """
                    UPDATE kpi_metrics SET target = %s, updated_at = NOW()
                    WHERE workspace_id = %s AND key = %s
                    """,
                    (target, ws, key),
                )
            if actual is not None:
                cursor.execute(
                    """
                    UPDATE kpi_metrics SET actual = %s, updated_at = NOW()
                    WHERE workspace_id = %s AND key = %s
                    """,
                    (actual, ws, key),
                )
        self.conn.commit()
        return self.get_kpis_dict().get(key, {"target": 0, "actual": 0})

    def get_weekly_notes(self):
        with self.conn.cursor() as cursor:
            cursor.execute(
                """
                SELECT * FROM weekly_notes
                WHERE workspace_id = %s
                ORDER BY created_at ASC
                """,
                (self.workspace_id,),
            )
            rows = cursor.fetchall()
        return [
            {"text": r["text"], "ts": _ts_ms(r.get("created_at"))} for r in rows
        ]

    def add_weekly_note(self, text):
        with self.conn.cursor() as cursor:
            cursor.execute(
                """
                INSERT INTO weekly_notes (workspace_id, text)
                VALUES (%s, %s) RETURNING *
                """,
                (self.workspace_id, text.strip()),
            )
            row = cursor.fetchone()
        self.conn.commit()
        return {"text": row["text"], "ts": _ts_ms(row.get("created_at"))}

    def get_content_ideas(self):
        with self.conn.cursor() as cursor:
            cursor.execute(
                """
                SELECT * FROM content_ideas
                WHERE workspace_id = %s
                ORDER BY created_at DESC
                """,
                (self.workspace_id,),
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
        ws = self.workspace_id
        with self.conn.cursor() as cursor:
            for idea in ideas:
                text = idea.get("text", "").strip()
                if not text:
                    continue
                fmt = idea.get("format", "LinkedIn post")
                cursor.execute(
                    """
                    INSERT INTO content_ideas (workspace_id, text, format, source)
                    VALUES (%s, %s, %s, %s) RETURNING *
                    """,
                    (ws, text, fmt, source),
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
        self.update_kpi("Content published", actual=len(self.get_content_ideas()))
        return created

    def add_content_idea(self, text, fmt="LinkedIn post"):
        return self.add_content_ideas_batch(
            [{"text": text, "format": fmt}], source="custom"
        )[0]

    def delete_content_idea(self, idea_id):
        with self.conn.cursor() as cursor:
            cursor.execute(
                """
                DELETE FROM content_ideas
                WHERE workspace_id = %s AND id = %s
                RETURNING id
                """,
                (self.workspace_id, idea_id),
            )
            deleted = cursor.fetchone()
        self.conn.commit()
        if deleted:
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
