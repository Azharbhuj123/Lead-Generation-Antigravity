import base64
import hashlib
import os

from cryptography.fernet import Fernet, InvalidToken


def _derive_dev_key() -> bytes:
    """Dev-only fallback when SETTINGS_ENCRYPTION_KEY is unset."""
    seed = (
        os.getenv("SETTINGS_ENCRYPTION_KEY")
        or os.getenv("DATABASE_URL")
        or "growth-os-dev-key"
    )
    digest = hashlib.sha256(seed.encode("utf-8")).digest()
    return base64.urlsafe_b64encode(digest)


def get_fernet() -> Fernet:
    raw = os.getenv("SETTINGS_ENCRYPTION_KEY", "").strip()
    if raw:
        return Fernet(raw.encode("utf-8") if isinstance(raw, str) else raw)
    return Fernet(_derive_dev_key())


def encrypt_value(plain: str) -> str:
    if not plain:
        return ""
    return get_fernet().encrypt(plain.encode("utf-8")).decode("utf-8")


def decrypt_value(cipher: str) -> str:
    if not cipher:
        return ""
    try:
        return get_fernet().decrypt(cipher.encode("utf-8")).decode("utf-8")
    except InvalidToken as e:
        raise RuntimeError(
            "Could not decrypt stored settings. Check SETTINGS_ENCRYPTION_KEY "
            "matches the key used when secrets were saved."
        ) from e


def mask_secret(value: str) -> str:
    if not value:
        return ""
    if len(value) <= 4:
        return "••••"
    return f"••••••{value[-4:]}"
