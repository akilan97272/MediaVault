from pathlib import Path

from app.crypto.kdf import derive_key, load_or_create_salt
from app.crypto.aes import encrypt_bytes, decrypt_bytes

#test 1
print("test 1---------------------------------------------")
salt = load_or_create_salt(Path("salt.bin"))

key = derive_key("Akilan123", salt)

message = b"Hello MediaVault!"

encrypted = encrypt_bytes(message, key)

print(encrypted)

decrypted = decrypt_bytes(encrypted, key)

print(decrypted)

print(message == decrypted)

#test 2
print("test 2---------------------------------------------")
enc1 = encrypt_bytes(message, key)
enc2 = encrypt_bytes(message, key)

print(enc1 == enc2)

#test 3
print("test 3---------------------------------------------")
wrong_key = derive_key("WrongPassword", salt)
decrypt_bytes(encrypted, wrong_key)

#test 4
print("test 4---------------------------------------------")
tampered = bytearray(encrypted)

tampered[25] ^= 1

decrypt_bytes(bytes(tampered), key)