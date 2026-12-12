#!/usr/bin/env python3
import json
import os
from datetime import datetime, timezone
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
RESULTS = Path(os.environ.get("TEST_RESULTS_DIR", ROOT / "Test Results"))
INPUT = RESULTS / "JSON" / "execution-results.json"
HISTORY = RESULTS / "History" / "executions.jsonl"


def main():
    payload = json.loads(INPUT.read_text(encoding="utf-8"))
    rows = payload.get("results", [])
    total = len(rows)
    passed = sum(row.get("status") == "PASSED" for row in rows)
    failed = sum(row.get("status") == "FAILED" for row in rows)
    blocked = sum(row.get("status") == "BLOCKED" for row in rows)
    record = {
        "date": payload.get("generatedAt") or datetime.now(timezone.utc).isoformat(),
        "run_id": os.environ.get("GITHUB_RUN_ID", "local"),
        "run_attempt": os.environ.get("GITHUB_RUN_ATTEMPT", "1"),
        "build_status": payload.get("buildStatus", "NOT_VERIFIED"),
        "deployment_status": payload.get("deploymentStatus", "NOT_VERIFIED"),
        "total": total,
        "passed": passed,
        "failed": failed,
        "blocked": blocked,
        "pass_percentage": round(passed * 100 / total, 2) if total else 0,
    }
    HISTORY.parent.mkdir(parents=True, exist_ok=True)
    previous = []
    if HISTORY.is_file():
        for line in HISTORY.read_text(encoding="utf-8").splitlines():
            try:
                previous.append(json.loads(line))
            except json.JSONDecodeError:
                continue
    previous.append(record)
    previous = previous[-100:]
    HISTORY.write_text(
        "".join(json.dumps(item, separators=(",", ":")) + "\n" for item in previous),
        encoding="utf-8",
    )
    print(f"Prepared historical evidence for {len(previous)} runs.")


if __name__ == "__main__":
    main()
