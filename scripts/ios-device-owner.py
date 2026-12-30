"""Local simulator leases. Uncertain ownership never grants access."""
import fcntl
import json
import os
from pathlib import Path
import re
import subprocess
import sys


def process_identity(pid):
    result = subprocess.run(
        ["ps", "-p", str(pid), "-o", "lstart="],
        capture_output=True, text=True, timeout=3, check=False,
    )
    return result.stdout.strip() if result.returncode == 0 else ""


def operate(args, base=None):
    if len(args) != 5:
        raise ValueError("Invalid simulator lease arguments")
    action, device, owner, pid, root = args
    if action not in ("acquire", "check", "release", "verify", "reconcile") or owner not in ("legacy", "frank", "codex"):
        raise ValueError("Invalid simulator lease operation or owner")
    if not re.fullmatch(r"[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}", device):
        raise ValueError("Invalid simulator UDID")
    lookup_pid = pid == "-" and action in ("verify", "reconcile")
    if (not lookup_pid and (not pid.isdigit() or int(pid) <= 1)) or not Path(root).is_absolute():
        raise ValueError("Invalid launcher PID or checkout")
    base = Path(base) if base is not None else Path("/tmp") / f"beerpassport-ios-owners-{os.getuid()}"
    base.mkdir(mode=0o700, exist_ok=True)
    stat = base.lstat()
    if base.is_symlink() or not base.is_dir() or stat.st_uid != os.getuid() or stat.st_mode & 0o077:
        raise ValueError("Unsafe simulator lease directory")
    lease = base / device.upper()
    with (base / "admission.lock").open("a") as guard:
        fcntl.flock(guard, fcntl.LOCK_EX)
        if action == "acquire":
            for other in base.iterdir():
                if other.is_symlink():
                    raise ValueError(f"Unsafe simulator lease: {other}; preserve it")
                if not other.is_dir():
                    continue
                try:
                    existing = json.loads((other / "owner.json").read_text())
                    other_owner = existing["owner"]
                    if other.is_symlink() or other_owner not in ("legacy", "frank", "codex"):
                        raise ValueError()
                except (OSError, ValueError, KeyError, TypeError):
                    raise ValueError(f"Unreadable simulator lease: {other}; preserve it")
                if other == lease or owner == "legacy" or other_owner in ("legacy", owner):
                    raise ValueError(f"Simulator session conflicts with {other_owner}; preserve {other}")
            identity = process_identity(pid)
            if not identity:
                raise ValueError("Simulator launcher process identity unavailable")
            record = {"owner": owner, "pid": int(pid), "identity": identity, "root": root}
            lease.mkdir(mode=0o700)
            # An interrupted write leaves an unreadable reservation, which fails closed.
            (lease / "owner.json").write_text(json.dumps(record))
            return
        try:
            if lease.is_symlink():
                raise ValueError()
            current = json.loads((lease / "owner.json").read_text())
            if lookup_pid:
                pid = str(current["pid"])
            if current["owner"] != owner or current["root"] != root or current["pid"] != int(pid):
                raise ValueError()
        except (OSError, ValueError, KeyError, TypeError):
            raise ValueError("No verified simulator launcher owns this device")
        if action == "reconcile":
            try:
                os.kill(int(pid), 0)
            except ProcessLookupError:
                (lease / "owner.json").unlink()
                lease.rmdir()
                return
            except PermissionError:
                raise ValueError("Launcher process cannot be inspected; preserve the lease")
            raise ValueError("Launcher PID is still present; preserve the lease")
        identity = process_identity(pid)
        if not identity or current.get("identity") != identity:
            raise ValueError("Simulator launcher process identity changed; preserve the lease")
        if action == "release":
            (lease / "owner.json").unlink()
            lease.rmdir()


if __name__ == "__main__":
    try:
        operate(sys.argv[1:])
    except (OSError, ValueError, subprocess.SubprocessError) as error:
        sys.exit(str(error))
