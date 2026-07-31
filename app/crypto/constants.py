from cryptography.hazmat.primitives import hashes

# ============================================================================
# Cryptographic Algorithms
# ============================================================================

# Key Derivation Function
KDF_ALGORITHM = "PBKDF2-HMAC-SHA256"

# Encryption Algorithm
ENCRYPTION_ALGORITHM = "AES-256-GCM"

# ============================================================================
# Key Derivation Settings
# ============================================================================

# AES-256 requires a 32-byte key
KEY_SIZE = 32  # bytes (256 bits)

# Salt size for PBKDF2
SALT_SIZE = 32  # bytes

# PBKDF2 iteration count
PBKDF2_ITERATIONS = 600_000

# Hash algorithm used by PBKDF2
HASH_ALGORITHM = hashes.SHA256()

# ============================================================================
# AES-GCM Settings
# ============================================================================

# Recommended nonce size for AES-GCM
NONCE_SIZE = 12  # bytes (96 bits)

# Authentication tag size
TAG_SIZE = 16  # bytes (128 bits)

# ============================================================================
# Vault Metadata
# ============================================================================

VAULT_VERSION = 1

CONFIG_FILE = "config.json"
SALT_FILE = "salt.bin"

# ============================================================================
# A Special Extension for Encrypted Files
# ============================================================================
ENCRYPTED_EXTENSION = ".mvault"