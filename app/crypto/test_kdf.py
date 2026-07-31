from pathlib import Path

from app.crypto.kdf import load_or_create_salt,derive_key, generate_salt

#test 1
salt = load_or_create_salt(Path("salt.bin"))

print(salt)
print(len(salt))

#test 2
salt = load_or_create_salt(Path("salt.bin"))

key1 = derive_key("Akilan123", salt)
key2 = derive_key("Akilan123", salt)

print(key1 == key2)

#test 3
key1 = derive_key("PasswordOne", salt)
key2 = derive_key("PasswordTwo", salt)

print(key1)
print(key2)

print(key1 == key2)

#test 4
salt1 = generate_salt()
salt2 = generate_salt()

key1 = derive_key("Akilan123", salt1)
key2 = derive_key("Akilan123", salt2)

print(key1 == key2)

#test 5
print(len(key1))