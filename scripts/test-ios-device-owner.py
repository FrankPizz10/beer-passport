"""Exercise real admission locks in an isolated temporary directory."""
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

SCRIPT = Path(__file__).with_name("ios-device-owner.py")
spec = importlib.util.spec_from_file_location("device_owner", SCRIPT)
owner = importlib.util.module_from_spec(spec)
spec.loader.exec_module(owner)
A = "00000000-0000-0000-0000-000000000001"
B = "00000000-0000-0000-0000-000000000002"


class DeviceOwnershipTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.base = Path(self.temp.name) / "owners"
        self.pid = str(os.getpid())
        self.root = self.temp.name

    def op(self, action, device=A, role="frank"):
        owner.operate([action, device, role, self.pid, self.root], self.base)

    def test_separate_devices_and_repeat_stop(self):
        self.op("acquire")
        owner.operate(["verify", A, "frank", "-", self.root], self.base)
        self.op("acquire", B, "codex")
        with self.assertRaises(ValueError):
            self.op("acquire", A, "codex")
        self.op("release")
        with self.assertRaises(ValueError):
            self.op("release")
        self.op("check", B, "codex")
        self.op("release", B, "codex")

    def test_concurrent_acquisition_has_one_winner(self):
        code = ("import importlib.util,sys; "
                "s=importlib.util.spec_from_file_location('owner',sys.argv[1]); "
                "m=importlib.util.module_from_spec(s); s.loader.exec_module(m); "
                "m.operate(['acquire',sys.argv[3],sys.argv[4],sys.argv[5],sys.argv[6]],sys.argv[2])")
        children = [subprocess.Popen([sys.executable, "-B", "-c", code, str(SCRIPT), str(self.base),
                                      A, role, self.pid, self.root],
                                     stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                    for role in ("frank", "codex") * 4]
        self.assertEqual(sum(p.wait() == 0 for p in children), 1)

    def test_interrupted_and_changed_identity_fail_closed(self):
        self.op("acquire")
        record = self.base / A / "owner.json"
        original = json.loads(record.read_text())
        record.write_text(json.dumps({**original, "identity": "different process"}))
        for action in ("check", "release", "reconcile"):
            with self.assertRaises(ValueError):
                self.op(action)
        self.assertTrue(record.exists())
        record.unlink()
        with self.assertRaises(ValueError):
            self.op("acquire", B, "codex")
        self.assertTrue(record.parent.exists())

    def test_stale_reconciliation_requires_absent_pid(self):
        self.op("acquire")
        with patch.object(owner.os, "kill", side_effect=PermissionError):
            with self.assertRaises(ValueError):
                self.op("reconcile")
        with patch.object(owner.os, "kill", side_effect=ProcessLookupError):
            self.op("reconcile")
        self.assertFalse((self.base / A).exists())

    def test_legacy_excludes_both_roles(self):
        self.op("acquire", A, "legacy")
        for role in ("frank", "codex"):
            with self.assertRaises(ValueError):
                self.op("acquire", B, role)


if __name__ == "__main__":
    unittest.main()
