#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

echo "=== [Immutable Core] Running Verifier Gate ==="

# 1. Show current Git branch
BRANCH="$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo 'no-git')"
echo "Current branch: $BRANCH"

# 2. Validate all Role YAML files
python3 - << 'PYEOF'
import sys, yaml
from pathlib import Path

required_keys = {"role_id", "domain", "mission", "model_tier", "allowed_tools", "quality_gates"}
role_files = sorted(Path(".agents/roles").glob("*.yaml"))
if not role_files:
    print("FAIL: No role YAML files found in .agents/roles/")
    sys.exit(1)

for rf in role_files:
    with rf.open("r", encoding="utf-8") as f:
        data = yaml.safe_load(f)
    missing = required_keys - set(data.keys())
    if missing:
        print(f"FAIL: {rf} missing keys: {sorted(missing)}")
        sys.exit(1)
    print(f"OK: Role validated -> {rf} ({data['role_id']})")
PYEOF

# 3. Validate JSON configs
python3 - << 'PYEOF'
import json
for path in ["mcp_config.json", "tools/custom/registry.json"]:
    with open(path, "r", encoding="utf-8") as f:
        json.load(f)
    print(f"OK: JSON validated -> {path}")
PYEOF

# 4. Run custom tool unit tests if present
if compgen -G "tools/custom/test_*.py" > /dev/null; then
    echo "Running custom tool tests..."
    python3 -m unittest discover -s tools/custom -p "test_*.py"
else
    echo "OK: No custom tool tests yet."
fi

echo "=== [PASS] All Verifier Gate checks succeeded ==="
