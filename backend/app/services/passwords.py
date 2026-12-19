from hashlib import scrypt
from hmac import compare_digest
from secrets import token_bytes
from threading import BoundedSemaphore

_workers = BoundedSemaphore(2)


def _derive(password: str, salt: bytes) -> bytes:
    with _workers:
        return scrypt(password.encode(), salt=salt, n=2**15, r=8, p=3, maxmem=64 * 1024**2, dklen=32)


def hash_password(password: str) -> str:
    salt = token_bytes(16)
    return f"scrypt-v1${salt.hex()}${_derive(password, salt).hex()}"


def verify_password(password: str, stored_hash: str | None) -> bool:
    salt, expected = bytes(16), bytes(32)
    valid_hash = False
    if stored_hash:
        try:
            version, salt_hex, result_hex = stored_hash.split("$")
            if version == "scrypt-v1" and len(salt_hex) == 32 and len(result_hex) == 64:
                salt, expected = bytes.fromhex(salt_hex), bytes.fromhex(result_hex)
                valid_hash = True
        except ValueError:
            pass
    matches = compare_digest(_derive(password, salt), expected)
    return valid_hash and matches
