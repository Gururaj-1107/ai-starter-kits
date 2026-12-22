import {ignored,source} from '../catalog/coverage.mjs';
export function verificationScript(kit){
 const checks=kit.test.split('\n').filter(s=>!s.startsWith('docker ')).map(s=>s.split(' '));
 return `"""Optional local check for a trusted, extracted project after README setup."""
import hashlib
import os
import re
import json
from pathlib import Path
import shutil
import subprocess
import sys

root = Path(__file__).resolve().parent
skip = re.compile(${JSON.stringify(ignored.source)}, re.I)
include = re.compile(${JSON.stringify(source.source)}, re.I)
hashes = {}
for base, dirs, names in os.walk(root):
    def allowed(name):
        path = Path(base) / name
        return not path.is_symlink() and not skip.search(path.relative_to(root).as_posix())
    dirs[:] = [d for d in dirs if allowed(d)]
    for name in names:
        path = Path(base) / name
        rel = path.relative_to(root).as_posix()
        if allowed(name) and include.search(rel) and path.is_file():
            hashes[rel] = hashlib.sha256(path.read_bytes()).hexdigest()
checks = ${JSON.stringify(checks)}
report = {"version": 3, "kit": "${kit.id}", "checks": []}
for args in checks:
    tool = sys.executable if args[0] == "python" else shutil.which(args[0])
    try:
        ok = bool(tool) and subprocess.run([tool, *args[1:]], cwd=root, timeout=300).returncode == 0
    except (OSError, subprocess.TimeoutExpired):
        ok = False
    report["checks"].append({"name": " ".join(args), "passed": ok})
    if not ok:
        break
report["hashes"] = hashes
(root / "verification.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
sys.exit(0 if ok and hashes else 1)
`;
}
