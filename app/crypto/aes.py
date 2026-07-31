from __future__ import annotations

import secrets
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from .constants import NONCE_SIZE, KEY_SIZE


def encrypt_bytes(data: bytes, key: bytes) -> bytes:
    """
    Encrypt raw bytes using AES-256-GCM.

    Returns:
        nonce + ciphertext
    """

    if not isinstance(data, bytes):
        raise TypeError("Data must be bytes.")

    if len(key) != KEY_SIZE:
        raise ValueError(
            f"Expected {KEY_SIZE}-byte key, got {len(key)}."
        )

    nonce = secrets.token_bytes(NONCE_SIZE)

    aes = AESGCM(key)

    ciphertext = aes.encrypt(
        nonce=nonce,
        data=data,
        associated_data=None,
    )

    return nonce + ciphertext


def decrypt_bytes(encrypted_data: bytes, key: bytes) -> bytes:
    """
    Decrypt bytes encrypted using encrypt_bytes().
    """

    if not isinstance(encrypted_data, bytes):
        raise TypeError("Encrypted data must be bytes.")

    if len(key) != 32:
        raise ValueError("AES-256 requires a 32-byte key.")

    nonce = encrypted_data[:NONCE_SIZE]
    ciphertext = encrypted_data[NONCE_SIZE:]

    aes = AESGCM(key)

    return aes.decrypt(
        nonce=nonce,
        data=ciphertext,
        associated_data=None,
    )
