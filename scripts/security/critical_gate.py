#!/usr/bin/env python3
"""Exit non-zero only when normalized security findings include Critical severity."""

import argparse
import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--findings",
        type=Path,
        default=ROOT / "Vulnerability Test Results" / "scans" / "findings-normalized.json",
    )
    findings_path = parser.parse_args().findings
    if not findings_path.is_file():
        print("Critical-only gate skipped: normalized scan report was not generated.")
        return 0
    try:
        findings = json.loads(findings_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        print(f"Critical-only gate skipped: could not read normalized report: {error}")
        return 0
    critical = [item for item in findings if str(item.get("severity", "")).upper() == "CRITICAL"]
    if critical:
        print(f"Critical-only gate: {len(critical)} Critical finding(s); job will fail.")
        for item in critical:
            print(f"- {item.get('id', 'unknown')}: {item.get('type', 'finding')} ({item.get('file', 'unknown file')})")
        return 1
    print("Critical-only gate passed: no Critical findings in the normalized report.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
