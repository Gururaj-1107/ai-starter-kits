export function verificationScript(kit){
 const checks=kit.test.split('\n').filter(s=>!s.startsWith('docker ')).map(s=>s.split(' '));
 return `"""Optional local check for a trusted, extracted project after README setup."""
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys

root = Path(__file__).resolve().parent
paths = ${JSON.stringify(kit.files)}
checks = ${JSON.stringify(checks)}
report = {"version": 2, "kit": "${kit.id}", "checks": []}
for args in checks:
    tool = sys.executable if args[0] == "python" else shutil.which(args[0])
    try:
        ok = bool(tool) and subprocess.run([tool, *args[1:]], cwd=root, timeout=300).returncode == 0
    except (OSError, subprocess.TimeoutExpired):
        ok = False
    report["checks"].append({"name": " ".join(args), "passed": ok})
    if not ok:
        break
report["hashes"] = {p: hashlib.sha256((root / p).read_bytes()).hexdigest()
                    for p in paths if (root / p).is_file()}
(root / "verification.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
sys.exit(0 if ok and len(report["hashes"]) == len(paths) else 1)
`;
}
