import os
import hashlib
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

KEY_PATH = os.path.join(
    os.path.dirname(__file__),
    "encryption.key"
)

MARKER = b"TSENC1"


def load_key():
    if os.path.exists(KEY_PATH):
        with open(KEY_PATH, "rb") as key_file:
            raw_key = key_file.read()

        if len(raw_key) == 32:
            return raw_key

        return hashlib.sha256(raw_key).digest()

    key = AESGCM.generate_key(bit_length=256)

    with open(KEY_PATH, "wb") as key_file:
        key_file.write(key)

    return key



def encrypt_file(file_data, key):
    aesgcm = AESGCM(key)
    nonce = os.urandom(12)

    encrypted_data = aesgcm.encrypt(
        nonce,
        file_data,
        None
    )

    return MARKER + nonce + encrypted_data


def decrypt_file(encrypted_data, key):
    if not encrypted_data.startswith(MARKER):
        raise ValueError("Invalid encrypted file")

    encrypted_data = encrypted_data[len(MARKER):]

    aesgcm = AESGCM(key)
    nonce = encrypted_data[:12]
    ciphertext = encrypted_data[12:]

    return aesgcm.decrypt(nonce, ciphertext, None)
