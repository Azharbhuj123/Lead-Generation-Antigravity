"""Users, workspaces, members — multi-tenant auth tables."""

from __future__ import annotations

import re
import threading

import psycopg2
from psycopg2.extras import RealDictCursor

from src.auth.security import generate_invite_code, hash_password
from src.config import validate_database_url

_SCHEMA_LOCK = threading.Lock()
_SCHEMA_READY = False
_ADVISORY_LOCK_KEY = 91524001


def bootstrap_tenancy_schema() -> None:
    """Run tenancy DDL once per process (startup). Avoids per-request deadlocks."""
    global _SCHEMA_READY
    if _SCHEMA_READY:
        return
    with _SCHEMA_LOCK:
        if _SCHEMA_READY:
            return
        conn = psycopg2.connect(validate_database_url())
        try:
            with conn.cursor() as cursor:
                cursor.execute("SELECT pg_advisory_lock(%s)", (_ADVISORY_LOCK_KEY,))
            try:
                ensure_tenancy_schema(conn)
            finally:
                with conn.cursor() as cursor:
                    cursor.execute(
                        "SELECT pg_advisory_unlock(%s)", (_ADVISORY_LOCK_KEY,)
                    )
            _SCHEMA_READY = True
        finally:
            conn.close()

ROLE_OWNER = "owner"
ROLE_ADMIN = "admin"
ROLE_MEMBER = "member"

_TENANT_TABLES = (
    "leads",
    "outreach_entries",
    "offers",
    "kpi_metrics",
    "weekly_notes",
    "content_ideas",
    "app_settings",
)


def ensure_tenancy_schema(conn) -> None:
    """Idempotent schema for auth + workspace_id on app tables."""
    with conn.cursor() as cursor:
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS users (
                id SERIAL PRIMARY KEY,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                name TEXT NOT NULL DEFAULT '',
                active_workspace_id INTEGER,
                created_at TIMESTAMPTZ DEFAULT NOW()
            )
            """
        )
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS workspaces (
                id SERIAL PRIMARY KEY,
                name TEXT NOT NULL,
                invite_code TEXT NOT NULL UNIQUE,
                owner_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
                created_at TIMESTAMPTZ DEFAULT NOW()
            )
            """
        )
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS workspace_members (
                workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                role TEXT NOT NULL DEFAULT 'member',
                joined_at TIMESTAMPTZ DEFAULT NOW(),
                PRIMARY KEY (workspace_id, user_id)
            )
            """
        )
        cursor.execute(
            """
            CREATE INDEX IF NOT EXISTS idx_workspace_members_user
            ON workspace_members(user_id)
            """
        )

        for table in _TENANT_TABLES:
            cursor.execute(
                f"ALTER TABLE {table} ADD COLUMN IF NOT EXISTS workspace_id INTEGER"
            )

        cursor.execute(
            """
            DO $$
            BEGIN
              IF EXISTS (
                SELECT 1 FROM pg_constraint WHERE conname = 'leads_url_key'
              ) THEN
                ALTER TABLE leads DROP CONSTRAINT leads_url_key;
              END IF;
            END $$;
            """
        )
        cursor.execute(
            """
            CREATE UNIQUE INDEX IF NOT EXISTS idx_leads_workspace_url
            ON leads(workspace_id, url)
            WHERE url IS NOT NULL AND url <> ''
            """
        )

    conn.commit()
    _backfill_default_workspace(conn)
    _migrate_tenant_primary_keys(conn)


def _row_bool(row, key: str) -> bool:
    if isinstance(row, dict):
        return bool(row.get(key))
    return bool(row[0])


def _table_workspace_pk_ready(cursor, table: str) -> bool:
    """True when composite (workspace_id, key) PK exists and workspace_id is NOT NULL."""
    cursor.execute(
        """
        SELECT EXISTS (
          SELECT 1
          FROM pg_constraint c
          JOIN pg_class t ON t.oid = c.conrelid
          WHERE t.relname = %s
            AND c.contype = 'p'
            AND (
              SELECT array_agg(a.attname ORDER BY array_position(c.conkey, a.attnum))
              FROM pg_attribute a
              WHERE a.attrelid = t.oid AND a.attnum = ANY(c.conkey)
            ) = ARRAY['workspace_id', 'key']::name[]
        ) AS composite_pk,
        (
          SELECT is_nullable
          FROM information_schema.columns
          WHERE table_schema = 'public'
            AND table_name = %s
            AND column_name = 'workspace_id'
        ) AS ws_nullable
        """,
        (table, table),
    )
    row = cursor.fetchone()
    if isinstance(row, dict):
        return bool(row.get("composite_pk")) and row.get("ws_nullable") == "NO"
    return bool(row[0]) and row[1] == "NO"


def _migrate_tenant_primary_keys(conn) -> None:
    """Move kpi_metrics / app_settings from global key PK to (workspace_id, key)."""
    with conn.cursor() as cursor:
        for table, pkey_name in (
            ("kpi_metrics", "kpi_metrics_pkey"),
            ("app_settings", "app_settings_pkey"),
        ):
            if _table_workspace_pk_ready(cursor, table):
                continue

            cursor.execute(
                """
                SELECT EXISTS (
                  SELECT 1
                  FROM pg_constraint c
                  JOIN pg_class t ON t.oid = c.conrelid
                  JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(c.conkey)
                  WHERE t.relname = %s
                    AND c.contype = 'p'
                    AND c.conname = %s
                    AND a.attname = 'key'
                    AND array_length(c.conkey, 1) = 1
                ) AS legacy_pk
                """,
                (table, pkey_name),
            )
            legacy_pk = _row_bool(cursor.fetchone(), "legacy_pk")

            if legacy_pk:
                cursor.execute(
                    f"ALTER TABLE {table} DROP CONSTRAINT {pkey_name}"
                )

            cursor.execute(
                f"""
                UPDATE {table}
                SET workspace_id = (
                    SELECT id FROM workspaces ORDER BY id LIMIT 1
                )
                WHERE workspace_id IS NULL
                """
            )

            cursor.execute(
                """
                SELECT is_nullable
                FROM information_schema.columns
                WHERE table_schema = 'public'
                  AND table_name = %s
                  AND column_name = 'workspace_id'
                """,
                (table,),
            )
            row = cursor.fetchone()
            nullable = (
                row["is_nullable"] if isinstance(row, dict) else row[0]
            )
            if nullable == "YES":
                cursor.execute(
                    f"ALTER TABLE {table} ALTER COLUMN workspace_id SET NOT NULL"
                )

            cursor.execute(
                """
                SELECT EXISTS (
                  SELECT 1 FROM pg_constraint c
                  JOIN pg_class t ON t.oid = c.conrelid
                  WHERE t.relname = %s AND c.contype = 'p'
                ) AS has_pk
                """,
                (table,),
            )
            has_pk = _row_bool(cursor.fetchone(), "has_pk")

            if not has_pk:
                cursor.execute(
                    f"ALTER TABLE {table} ADD PRIMARY KEY (workspace_id, key)"
                )

            cursor.execute(
                f"""
                CREATE UNIQUE INDEX IF NOT EXISTS idx_{table}_workspace_key
                ON {table}(workspace_id, key)
                """
            )

    conn.commit()


def _backfill_default_workspace(conn) -> None:
    with conn.cursor(cursor_factory=RealDictCursor) as cursor:
        cursor.execute("SELECT id FROM workspaces ORDER BY id LIMIT 1")
        row = cursor.fetchone()
        if row:
            default_ws = row["id"]
        else:
            invite = generate_invite_code()
            cursor.execute(
                """
                INSERT INTO workspaces (name, invite_code, owner_id)
                VALUES ('Default workspace', %s, NULL)
                RETURNING id
                """,
                (invite,),
            )
            default_ws = cursor.fetchone()["id"]

        for table in _TENANT_TABLES:
            cursor.execute(
                f"""
                UPDATE {table}
                SET workspace_id = %s
                WHERE workspace_id IS NULL
                """,
                (default_ws,),
            )
    conn.commit()


class TenancyDB:
    def __init__(self, conn):
        self.conn = conn

    def create_user(
        self, email: str, password: str, name: str, workspace_name: str
    ) -> dict:
        email = email.strip().lower()
        if not _valid_email(email):
            raise ValueError("Invalid email address")
        if len(password) < 8:
            raise ValueError("Password must be at least 8 characters")

        pwd_hash = hash_password(password)
        display_name = (name or email.split("@")[0]).strip()

        with self.conn.cursor(cursor_factory=RealDictCursor) as cursor:
            cursor.execute("SELECT id FROM users WHERE email = %s", (email,))
            if cursor.fetchone():
                raise ValueError("An account with this email already exists")

            cursor.execute(
                """
                INSERT INTO users (email, password_hash, name)
                VALUES (%s, %s, %s)
                RETURNING id, email, name, created_at
                """,
                (email, pwd_hash, display_name),
            )
            user = cursor.fetchone()
            user_id = user["id"]

            ws_name = (workspace_name or f"{display_name}'s workspace").strip()
            invite = _unique_invite_code(cursor)
            cursor.execute(
                """
                INSERT INTO workspaces (name, invite_code, owner_id)
                VALUES (%s, %s, %s)
                RETURNING id, name, invite_code, created_at
                """,
                (ws_name, invite, user_id),
            )
            workspace = cursor.fetchone()
            ws_id = workspace["id"]

            cursor.execute(
                """
                INSERT INTO workspace_members (workspace_id, user_id, role)
                VALUES (%s, %s, %s)
                """,
                (ws_id, user_id, ROLE_OWNER),
            )
            cursor.execute(
                "UPDATE users SET active_workspace_id = %s WHERE id = %s",
                (ws_id, user_id),
            )

        self.conn.commit()
        return {
            "user": _user_row(user, active_workspace_id=ws_id),
            "workspace": _workspace_row(workspace),
        }

    def authenticate(self, email: str, password: str) -> dict | None:
        from src.auth.security import verify_password

        email = email.strip().lower()
        with self.conn.cursor(cursor_factory=RealDictCursor) as cursor:
            cursor.execute(
                """
                SELECT id, email, password_hash, name, active_workspace_id, created_at
                FROM users WHERE email = %s
                """,
                (email,),
            )
            row = cursor.fetchone()
        if not row or not verify_password(password, row["password_hash"]):
            return None
        return _user_row(row)

    def get_user_by_id(self, user_id: int) -> dict | None:
        with self.conn.cursor(cursor_factory=RealDictCursor) as cursor:
            cursor.execute(
                """
                SELECT id, email, name, active_workspace_id, created_at
                FROM users WHERE id = %s
                """,
                (user_id,),
            )
            row = cursor.fetchone()
        return _user_row(row) if row else None

    def set_active_workspace(self, user_id: int, workspace_id: int) -> dict | None:
        if not self.user_has_workspace(user_id, workspace_id):
            raise ValueError("You are not a member of this workspace")
        with self.conn.cursor(cursor_factory=RealDictCursor) as cursor:
            cursor.execute(
                """
                UPDATE users SET active_workspace_id = %s
                WHERE id = %s
                RETURNING id, email, name, active_workspace_id, created_at
                """,
                (workspace_id, user_id),
            )
            row = cursor.fetchone()
        self.conn.commit()
        return _user_row(row) if row else None

    def list_workspaces_for_user(self, user_id: int) -> list[dict]:
        with self.conn.cursor(cursor_factory=RealDictCursor) as cursor:
            cursor.execute(
                """
                SELECT w.id, w.name, w.invite_code, w.owner_id, w.created_at,
                       m.role, m.joined_at
                FROM workspace_members m
                JOIN workspaces w ON w.id = m.workspace_id
                WHERE m.user_id = %s
                ORDER BY w.name ASC
                """,
                (user_id,),
            )
            rows = cursor.fetchall()
        return [_workspace_row(r, role=r["role"]) for r in rows]

    def create_workspace(self, user_id: int, name: str) -> dict:
        ws_name = (name or "New workspace").strip()
        if not ws_name:
            raise ValueError("Workspace name is required")
        with self.conn.cursor(cursor_factory=RealDictCursor) as cursor:
            invite = _unique_invite_code(cursor)
            cursor.execute(
                """
                INSERT INTO workspaces (name, invite_code, owner_id)
                VALUES (%s, %s, %s)
                RETURNING id, name, invite_code, owner_id, created_at
                """,
                (ws_name, invite, user_id),
            )
            workspace = cursor.fetchone()
            ws_id = workspace["id"]
            cursor.execute(
                """
                INSERT INTO workspace_members (workspace_id, user_id, role)
                VALUES (%s, %s, %s)
                """,
                (ws_id, user_id, ROLE_OWNER),
            )
            cursor.execute(
                "UPDATE users SET active_workspace_id = %s WHERE id = %s",
                (ws_id, user_id),
            )
        self.conn.commit()
        return _workspace_row(workspace, role=ROLE_OWNER)

    def join_workspace(self, user_id: int, invite_code: str) -> dict:
        code = (invite_code or "").strip().upper()
        if not code:
            raise ValueError("Workspace code is required")
        with self.conn.cursor(cursor_factory=RealDictCursor) as cursor:
            cursor.execute(
                """
                SELECT id, name, invite_code, owner_id, created_at
                FROM workspaces WHERE UPPER(invite_code) = %s
                """,
                (code,),
            )
            workspace = cursor.fetchone()
            if not workspace:
                raise ValueError("Invalid workspace code")

            ws_id = workspace["id"]
            cursor.execute(
                """
                SELECT 1 FROM workspace_members
                WHERE workspace_id = %s AND user_id = %s
                """,
                (ws_id, user_id),
            )
            if not cursor.fetchone():
                cursor.execute(
                    """
                    INSERT INTO workspace_members (workspace_id, user_id, role)
                    VALUES (%s, %s, %s)
                    """,
                    (ws_id, user_id, ROLE_MEMBER),
                )
            cursor.execute(
                "UPDATE users SET active_workspace_id = %s WHERE id = %s",
                (ws_id, user_id),
            )
        self.conn.commit()
        return _workspace_row(workspace, role=ROLE_MEMBER)

    def user_has_workspace(self, user_id: int, workspace_id: int) -> bool:
        with self.conn.cursor() as cursor:
            cursor.execute(
                """
                SELECT 1 FROM workspace_members
                WHERE user_id = %s AND workspace_id = %s
                """,
                (user_id, workspace_id),
            )
            return cursor.fetchone() is not None

    def get_member_role(self, user_id: int, workspace_id: int) -> str | None:
        with self.conn.cursor() as cursor:
            cursor.execute(
                """
                SELECT role FROM workspace_members
                WHERE user_id = %s AND workspace_id = %s
                """,
                (user_id, workspace_id),
            )
            row = cursor.fetchone()
        return row[0] if row else None

    def list_members(self, workspace_id: int) -> list[dict]:
        with self.conn.cursor(cursor_factory=RealDictCursor) as cursor:
            cursor.execute(
                """
                SELECT u.id, u.email, u.name, m.role, m.joined_at
                FROM workspace_members m
                JOIN users u ON u.id = m.user_id
                WHERE m.workspace_id = %s
                ORDER BY m.joined_at ASC
                """,
                (workspace_id,),
            )
            rows = cursor.fetchall()
        return [
            {
                "id": r["id"],
                "email": r["email"],
                "name": r["name"],
                "role": r["role"],
                "joined_at": r["joined_at"].isoformat() if r["joined_at"] else None,
            }
            for r in rows
        ]

    def add_member_by_email(
        self, workspace_id: int, email: str, role: str = ROLE_MEMBER
    ) -> dict:
        email = email.strip().lower()
        if role not in (ROLE_OWNER, ROLE_ADMIN, ROLE_MEMBER):
            role = ROLE_MEMBER
        with self.conn.cursor(cursor_factory=RealDictCursor) as cursor:
            cursor.execute("SELECT id, email, name FROM users WHERE email = %s", (email,))
            user = cursor.fetchone()
            if not user:
                raise ValueError(
                    "No user with that email. They must sign up first, or share the workspace code."
                )
            cursor.execute(
                """
                INSERT INTO workspace_members (workspace_id, user_id, role)
                VALUES (%s, %s, %s)
                ON CONFLICT (workspace_id, user_id) DO UPDATE SET role = EXCLUDED.role
                RETURNING role
                """,
                (workspace_id, user["id"], role),
            )
            member_role = cursor.fetchone()["role"]
        self.conn.commit()
        return {
            "id": user["id"],
            "email": user["email"],
            "name": user["name"],
            "role": member_role,
        }

    def remove_member(self, workspace_id: int, target_user_id: int) -> bool:
        with self.conn.cursor() as cursor:
            cursor.execute(
                """
                SELECT role FROM workspace_members
                WHERE workspace_id = %s AND user_id = %s
                """,
                (workspace_id, target_user_id),
            )
            row = cursor.fetchone()
            if not row:
                return False
            if row[0] == ROLE_OWNER:
                raise ValueError("Cannot remove the workspace owner")
            cursor.execute(
                """
                DELETE FROM workspace_members
                WHERE workspace_id = %s AND user_id = %s
                RETURNING user_id
                """,
                (workspace_id, target_user_id),
            )
            deleted = cursor.fetchone()
        self.conn.commit()
        return deleted is not None


def _valid_email(email: str) -> bool:
    return bool(re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email))


def _unique_invite_code(cursor) -> str:
    for _ in range(20):
        code = generate_invite_code()
        cursor.execute(
            "SELECT 1 FROM workspaces WHERE invite_code = %s", (code,)
        )
        if not cursor.fetchone():
            return code
    raise RuntimeError("Could not generate unique workspace code")


def _user_row(row, active_workspace_id=None) -> dict:
    if not row:
        return None
    return {
        "id": row["id"],
        "email": row["email"],
        "name": row.get("name") or "",
        "active_workspace_id": active_workspace_id
        if active_workspace_id is not None
        else row.get("active_workspace_id"),
        "created_at": row["created_at"].isoformat() if row.get("created_at") else None,
    }


def _workspace_row(row, role: str | None = None) -> dict:
    return {
        "id": row["id"],
        "name": row["name"],
        "invite_code": row["invite_code"],
        "owner_id": row.get("owner_id"),
        "role": role,
        "created_at": row["created_at"].isoformat() if row.get("created_at") else None,
    }
