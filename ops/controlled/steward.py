"""Create a new local steward candidate; custody is a separate operator decision."""
import getpass
import hashlib
import re
import secrets
import subprocess
import sys
import warnings


def create(handle, password):
    if not re.fullmatch("[a-z][a-z0-9_]{2,31}", handle) or handle in {"demo_curator", "demo_reader"}:
        raise ValueError("Invalid steward handle")
    if not 12 <= len(password.encode("utf-16-le")) // 2 <= 128:
        raise ValueError("Password must contain 12 to 128 UTF-16 code units")
    # Spring Security PBKDF2 v5.8 serializes the salt followed by the derived key.
    # The disposable HTTPS login test verifies interoperability with the actual encoder.
    salt = secrets.token_bytes(16)
    derived = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 310000, 32)
    encoded = "{pbkdf2@SpringSecurity_v5_8}" + (salt + derived).hex()
    sql = ("INSERT INTO account(handle,password_hash) VALUES ('" + handle + "','" + encoded + "');")
    cmd = ["docker", "compose", "-p", "communityplatform-lowcost", "--env-file", ".lowcost/stack.env",
           "-f", "compose.lowcost.yaml", "exec", "-T", "db", "psql", "-Xq", "-v", "ON_ERROR_STOP=1",
           "-U", "postgres", "-d", "portfolio_demo"]
    # Suppress SQL diagnostics containing a conflicting row or password verifier.
    run = subprocess.run(cmd, input=sql, text=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    if run.returncode:
        raise SystemExit("Account creation failed. Check database availability and handle uniqueness.")


def main():
    if len(sys.argv) != 2 or not sys.stdin.isatty():
        raise SystemExit("Run interactively from the runtime directory: python3 ops/controlled/steward.py HANDLE")
    warnings.simplefilter("error", getpass.GetPassWarning)
    password = getpass.getpass("New password: ")
    if password != getpass.getpass("Confirm password: "):
        raise SystemExit("Passwords differ")
    create(sys.argv[1], password)
    print("Account created. Verify its operator before the separate custody transaction.")


if __name__ == "__main__":
    main()
