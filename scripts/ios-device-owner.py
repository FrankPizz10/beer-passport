"""Local simulator leases. Fail closed on stale or unreadable ownership."""
import fcntl
import json
import os
from pathlib import Path
import re
import subprocess
import sys

action, device, owner, pid, root = sys.argv[1:]
if action not in ("acquire", "check", "release", "verify", "reconcile") or owner not in ("legacy", "frank", "codex"):
    sys.exit("Invalid simulator lease operation or owner")
if not re.fullmatch(r"[0-9a-fA-F-]{36}", device):
    sys.exit("Invalid simulator UDID")
base = Path("/tmp") / f"beerpassport-ios-owners-{os.getuid()}"
base.mkdir(mode=0o700, exist_ok=True)
stat = base.lstat()
if not base.is_dir() or base.is_symlink() or stat.st_uid != os.getuid() or stat.st_mode & 0o077:
    sys.exit("Unsafe simulator lease directory")
lease = base / device.upper()
guard = (base / "admission.lock").open("a")
fcntl.flock(guard, fcntl.LOCK_EX)
if action == "acquire":
    for other in base.iterdir():
        if not other.is_dir():
            continue
        try:
            existing = json.loads((other / "owner.json").read_text())
        except (OSError, ValueError):
            sys.exit(f"Unreadable simulator lease: {other}; preserve it for inspection")
        if owner == "legacy" or existing["owner"] in ("legacy", owner):
            sys.exit(f"Simulator session conflicts with {existing['owner']}; preserve {other}")
if action in ("verify", "reconcile"):
    try:
        current = json.loads((lease / "owner.json").read_text())
        pid = str(current["pid"])
        if current["owner"] != owner or current["root"] != root:
            sys.exit("Simulator belongs to another session")
    except (OSError, ValueError, KeyError):
        sys.exit("No verified simulator launcher owns this device")
identity = subprocess.run(["ps", "-p", pid, "-o", "lstart="], capture_output=True, text=True).stdout.strip()
if action == "reconcile":
    try:
        os.kill(int(pid), 0)
        sys.exit("Launcher PID is still present; preserve the lease")
    except ProcessLookupError:
        pass
    except PermissionError:
        sys.exit("Launcher process cannot be inspected; preserve the lease")
    (lease / "owner.json").unlink()
    lease.rmdir()
    sys.exit(0)
if not identity:
    sys.exit("Simulator launcher process identity unavailable")
record = {"owner": owner, "pid": int(pid), "identity": identity, "root": root}
try:
    if action == "acquire":
        lease.mkdir(mode=0o700)
        (lease / "owner.json").write_text(json.dumps(record))
    elif action in ("check", "release", "verify"):
        current = json.loads((lease / "owner.json").read_text())
        if current != record:
            sys.exit("Simulator lease belongs to another session")
        if action == "release":
            (lease / "owner.json").unlink()
            lease.rmdir()
    else:
        sys.exit("Unknown lease operation")
except (OSError, ValueError):
    sys.exit(f"Simulator {device} is reserved or its lease is unreadable; preserve it and inspect {lease}")
