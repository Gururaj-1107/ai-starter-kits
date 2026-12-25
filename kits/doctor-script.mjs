import {runtimeChecks} from '../catalog/launch.mjs';

export function doctorScript(kit){
 return String.raw`# Run with Python 3.13 -I in a trusted checkout. No installs, app code or raw logs.
import importlib.metadata
import json
import os
from pathlib import Path
import re
import shutil
import socket
import subprocess
import sys

root = Path(__file__).resolve().parent
codes = ${JSON.stringify(runtimeChecks(kit))}
port = ${kit.port}


def probe(name, *args):
    binary = shutil.which(name)
    if not binary:
        return ""
    try:
        env = dict(os.environ, GOTOOLCHAIN="local", GOPROXY="off")
        result = subprocess.run([binary, *args], capture_output=True, timeout=6,
                                cwd=root, env=env)
        if result.returncode == 0:
            return (result.stdout + result.stderr).decode(errors="replace")
    except (OSError, subprocess.TimeoutExpired):
        pass
    return ""


def version(output):
    pair = re.search(r"(\d+)\.(\d+)", output)
    return tuple(map(int, pair.groups())) if pair else (0, 0)


def packages():
    for line in (root / "requirements.txt").read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        name, sep, pin = line.partition("==")
        if not sep or importlib.metadata.version(name) != pin:
            return False
    return True


def check(code):
    if code == "python":
        return sys.version_info[:2] == (3, 13)
    if code == "venv":
        return sys.prefix != sys.base_prefix
    if code == "packages":
        return packages()
    if code == "go":
        required = re.search(r"(?m)^go\s+([0-9.]+)", (root / "go.mod").read_text())
        return version(probe("go", "version")) >= (version(required[1]) if required else (1, 22))
    if code == "module":
        return re.search(r"(?m)^module\s+\S+", (root / "go.mod").read_text())
    if code == "java":
        return all(version(probe(cmd, "-version")) >= (17, 0) for cmd in ("java", "javac"))
    if code == "maven":
        return version(probe("mvn", "-version")) >= (3, 9)
    if code == "docker":
        return probe("docker", "compose", "version") and probe("docker", "info")
    if code == "postgres":
        return "db" in probe("docker", "compose", "ps", "--services", "--status", "running").split()
    if code == "port":
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", int(os.getenv("PORT", port))))
        return True
    return os.access(root, os.W_OK)


failures = []
for code in codes:
    try:
        if check(code):
            continue
    except (OSError, ValueError, OverflowError, importlib.metadata.PackageNotFoundError):
        pass
    failures.append(code)
report = {"version": 1, "configuration": "${kit.id}", "mode": "standalone", "failures": failures}
target = root / "SETUP_REPORT.json"
if target.is_symlink():
    raise SystemExit("Choose a regular report file.")
target.write_text(json.dumps(report, indent=2), encoding="utf-8")
print("Review SETUP_REPORT.json" if failures else "Setup checks passed")
sys.exit(1 if failures else 0)
`;
}
