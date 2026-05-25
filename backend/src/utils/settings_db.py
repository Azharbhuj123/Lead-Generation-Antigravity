import os
from datetime import datetime, timezone

from src.data.settings_catalog import (
    ALL_SETTING_KEYS,
    DEFAULT_SETTINGS,
    ENV_FALLBACK,
    SECRET_KEYS,
)
from src.utils.secure_store import decrypt_value, encrypt_value, mask_secret


class SettingsMixin:
    """Encrypted app settings (v3)."""

    def create_settings_tables(self):
        with self.conn.cursor() as cursor:
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS app_settings (
                    key TEXT PRIMARY KEY,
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
                "SELECT value, is_secret FROM app_settings WHERE key = %s",
                (key,),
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
            return os.getenv(env_name, default) or default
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
        stored = encrypt_value(value) if is_secret and value else (value or "")
        with self.conn.cursor() as cursor:
            cursor.execute(
                """
                INSERT INTO app_settings (key, value, is_secret, updated_at)
                VALUES (%s, %s, %s, NOW())
                ON CONFLICT (key) DO UPDATE SET
                    value = EXCLUDED.value,
                    is_secret = EXCLUDED.is_secret,
                    updated_at = NOW()
                """,
                (key, stored, is_secret),
            )
        self.conn.commit()

    def seed_settings_from_env(self):
        with self.conn.cursor() as cursor:
            cursor.execute("SELECT COUNT(*) AS c FROM app_settings")
            if cursor.fetchone()["c"] > 0:
                return
        for key in ALL_SETTING_KEYS:
            env_name = ENV_FALLBACK.get(key)
            val = os.getenv(env_name, "") if env_name else DEFAULT_SETTINGS.get(key, "")
            if val:
                self.set_setting_value(key, str(val))
            elif key in DEFAULT_SETTINGS and DEFAULT_SETTINGS[key]:
                self.set_setting_value(key, DEFAULT_SETTINGS[key])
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

    def update_settings_bulk(self, updates: dict[str, str]) -> dict:
        applied = []
        for key, value in updates.items():
            if key not in ALL_SETTING_KEYS:
                continue
            if value is None:
                continue
            text = str(value).strip()
            if key in SECRET_KEYS and not text:
                continue
            if text.startswith("••••"):
                continue
            self.set_setting_value(key, text)
            applied.append(key)
        return self.get_settings_public_view()
