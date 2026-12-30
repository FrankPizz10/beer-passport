"""Capture only after the primary display contains the requested screen text."""
import argparse
import os
from pathlib import Path
import subprocess
import tempfile
import time

parser = argparse.ArgumentParser()
parser.add_argument("--udid", required=True)
parser.add_argument("--owner", choices=("legacy", "frank", "codex"), required=True)
parser.add_argument("--text", required=True)
parser.add_argument("--appearance", choices=("light", "dark"), required=True)
parser.add_argument("--output", type=Path, required=True)
parser.add_argument("--checkout", type=Path, help="Owned app checkout when using tools from another worktree")
args = parser.parse_args()
tools = Path(__file__).resolve().parents[1]
root = args.checkout.resolve() if args.checkout else tools


def run(*command):
    return subprocess.check_output(command, text=True, cwd=root).strip()


def owned():
    run("python3", str(tools / "scripts/ios-device-owner.py"), "verify",
        args.udid, args.owner, "-", str(root))


if args.output.exists():
    parser.error("Output already exists; choose a new path")
if not args.text.strip():
    parser.error("Expected text must not be empty")
with tempfile.TemporaryDirectory(prefix="beerpassport-capture-") as tmp:
    image = Path(tmp) / "screen.png"
    consecutive = 0
    for _ in range(12):
        owned()
        before = run("xcrun", "simctl", "ui", args.udid, "appearance")
        if before != args.appearance:
            raise SystemExit("Simulator appearance differs from the requested appearance")
        image.unlink(missing_ok=True)
        run("xcrun", "simctl", "io", args.udid, "screenshot", "--display=primary", "--type=png", str(image))
        text = run("xcrun", "swift", str(tools / "scripts/ios-screen-text.swift"), str(image))
        after = run("xcrun", "simctl", "ui", args.udid, "appearance")
        expected = " ".join(args.text.casefold().split())
        recognized = " ".join(text.casefold().split())
        consecutive = consecutive + 1 if before == after and expected in recognized else 0
        if consecutive >= 2:
            # Exclusive creation avoids replacing an existing capture.
            with args.output.open("xb") as output:
                output.write(image.read_bytes())
            print(args.output)
            break
        time.sleep(1)
    else:
        raise SystemExit("Primary display did not show the expected text twice; no capture saved")
