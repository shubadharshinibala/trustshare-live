from encryption import encrypt_file, decrypt_file, load_key

key = load_key()
original = b"TrustShare Integrity Test"
encrypted = encrypt_file(original, key)

print("Original decryption:", decrypt_file(encrypted, key) == original)

tampered = encrypted[:-1] + bytes([encrypted[-1] ^ 1])

try:
    decrypt_file(tampered, key)
    print("Integrity Test: FAILED")
except Exception:
    print("Integrity Test: PASSED - Modified data rejected")
