from __future__ import annotations

from pathlib import Path
import secrets

from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

from app.crypto.constants import (HASH_ALGORITHM, KEY_SIZE, PBKDF2_ITERATIONS, SALT_SIZE,)


def generate_salt() -> bytes:
    """
    Generate a cryptographically secure random salt.
    """
    return secrets.token_bytes(SALT_SIZE)


def derive_key(password: str, salt: bytes) -> bytes:
    """
    Derive a 256-bit encryption key from a password.

    Args:
        password: User's master password.
        salt: Random salt.

    Returns:
        32-byte encryption key.
    """

    if not password:
        raise ValueError("Password cannot be empty.")

    if not isinstance(salt, bytes):
        raise TypeError("Salt must be bytes.")

    kdf = PBKDF2HMAC(
        algorithm=HASH_ALGORITHM,
        length=KEY_SIZE,
        salt=salt,
        iterations=PBKDF2_ITERATIONS,
    )

    return kdf.derive(password.encode("utf-8"))


def load_or_create_salt(salt_path: Path) -> bytes:
    """
    Load an existing salt or create one if it doesn't exist.

    Args:
        salt_path: Location of salt.bin

    Returns:
        Salt bytes.
    """

    salt_path = Path(salt_path)

    if salt_path.exists():
        salt = salt_path.read_bytes()

        if len(salt) != SALT_SIZE:
            raise ValueError(
                f"Invalid salt length. Expected {SALT_SIZE} bytes."
            )

        return salt

    salt = generate_salt()

    salt_path.parent.mkdir(parents=True, exist_ok=True)
    salt_path.write_bytes(salt)

    return salt
