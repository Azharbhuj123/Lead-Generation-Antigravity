import os
from datetime import datetime, timezone

from src.data.settings_catalog import (
    ALL_SETTING_KEYS,
    DEFAULT_SETTINGS,
    ENV_FALLBACK,
    SECRET_KEYS,
)
from src.utils.secure_store import decrypt_value, encrypt_value, mask_secret

_PLACEHOLDER_MARKERS = (
    "your_",
    "_here",
    "example.com",
    "placeholder",
    "changeme",
)


def _looks_like_placeholder(value: str) -> bool:
    lower = value.strip().lower()
    if not lower:
        return True
    return any(marker in lower for marker in _PLACEHOLDER_MARKERS)


class SettingsMixin:
    """Encrypted app settings (v3)."""

    def create_settings_tables(self):
        with self.conn.cursor() as cursor:
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS app_settings (
                    workspace_id INTEGER,
                    key TEXT NOT NULL,
                    value TEXT NOT NULL DEFAULT '',
                    is_secret BOOLEAN NOT NULL DEFAULT FALSE,
                    updated_at TIMESTAMPTZ DEFAULT NOW()
                )
                """
            )
        self.conn.commit()

    def _read_setting_row(self, key: str) -> str | None:
        with self.conn.cursor() as cursor:
            cursor.execute(
                """
                SELECT value, is_secret FROM app_settings
                WHERE workspace_id = %s AND key = %s
                """,
                (self.workspace_id, key),
            )
            row = cursor.fetchone()
        if not row:
            return None
        raw = row["value"] or ""
        if row["is_secret"] and raw:
            return decrypt_value(raw)
        return raw

    def get_setting_value(self, key: str, default: str = "") -> str:
        if key not in ALL_SETTING_KEYS:
            return default
        stored = self._read_setting_row(key)
        if stored is not None:
            return stored
        env_name = ENV_FALLBACK.get(key)
        if env_name:
            env_val = (os.getenv(env_name, default) or default).strip()
            if env_val and _looks_like_placeholder(env_val):
                return default
            return env_val
        return DEFAULT_SETTINGS.get(key, default)

    def get_setting_int(self, key: str, default: int = 0) -> int:
        try:
            return int(self.get_setting_value(key, str(default)))
        except (TypeError, ValueError):
            return default

    def set_setting_value(self, key: str, value: str) -> None:
        if key not in ALL_SETTING_KEYS:
            raise ValueError(f"Unknown setting key: {key}")
        is_secret = key in SECRET_KEYS
        try:
            stored = encrypt_value(value) if is_secret and value else (value or "")
        except (ValueError, TypeError) as e:
            raise RuntimeError(
                "Could not encrypt API keys. Set a valid SETTINGS_ENCRYPTION_KEY "
                "in backend/.env (run: python -c "
                "\"from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())\""
                ")."
            ) from e
        with self.conn.cursor() as cursor:
            cursor.execute(
                """
                INSERT INTO app_settings (workspace_id, key, value, is_secret, updated_at)
                VALUES (%s, %s, %s, %s, NOW())
                ON CONFLICT (workspace_id, key) DO UPDATE SET
                    value = EXCLUDED.value,
                    is_secret = EXCLUDED.is_secret,
                    updated_at = NOW()
                """,
                (self.workspace_id, key, stored, is_secret),
            )
        self.conn.commit()

    def seed_settings_from_env(self):
        with self.conn.cursor() as cursor:
            cursor.execute(
                "SELECT COUNT(*) AS c FROM app_settings WHERE workspace_id = %s",
                (self.workspace_id,),
            )
            if cursor.fetchone()["c"] > 0:
                return
        for key in ALL_SETTING_KEYS:
            env_name = ENV_FALLBACK.get(key)
            val = os.getenv(env_name, "") if env_name else DEFAULT_SETTINGS.get(key, "")
            text = str(val).strip() if val else ""
            if text and not _looks_like_placeholder(text):
                self.set_setting_value(key, text)
            elif key in DEFAULT_SETTINGS and DEFAULT_SETTINGS[key]:
                default_text = str(DEFAULT_SETTINGS[key]).strip()
                if default_text and not _looks_like_placeholder(default_text):
                    self.set_setting_value(key, default_text)
        self.conn.commit()

    def get_settings_public_view(self) -> dict:
        """UI-safe settings (secrets masked)."""
        out = {}
        for key in sorted(ALL_SETTING_KEYS):
            val = self.get_setting_value(key, "")
            if key in SECRET_KEYS:
                out[key] = {
                    "value": mask_secret(val) if val else "",
                    "has_value": bool(val),
                    "masked": True,
                }
            else:
                out[key] = {
                    "value": val,
                    "has_value": bool(str(val).strip()),
                    "masked": False,
                }
        return out

    def get_runtime_settings(self) -> dict[str, str]:
        return {key: self.get_setting_value(key, "") for key in ALL_SETTING_KEYS}

    def update_settings_bulk(self, updates: dict) -> dict:
        applied = []
        for key, value in updates.items():
            if key not in ALL_SETTING_KEYS:
                continue
            if value is None:
                continue
            text = str(value).strip()
            if key in SECRET_KEYS:
                if not text:
                    continue
                if text.startswith("••••") or "••••" in text[:8]:
                    continue
            self.set_setting_value(key, text)
            applied.append(key)
        self.conn.commit()
        return self.get_settings_public_view()
