#!/usr/bin/env python3
import json
import os
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
RESULTS = Path(os.environ.get("TEST_RESULTS_DIR", ROOT / "Test Results"))
PAYLOAD = RESULTS / "JSON" / "execution-results.json"


def main():
    if not PAYLOAD.is_file():
        print("CI gate failed: execution-results.json was not generated.")
        return 1
    payload = json.loads(PAYLOAD.read_text(encoding="utf-8"))
    rows = payload.get("results", [])
    total = len(rows)
    passed = sum(row.get("status") == "PASSED" for row in rows)
    failed = sum(row.get("status") == "FAILED" for row in rows)
    executed = passed + failed
    critical = [row for row in rows if row.get("priority") == "Critical"]
    critical_failed = sum(row.get("status") == "FAILED" for row in critical)
    pass_rate = passed * 100 / total if total else 0
    critical_failure_rate = critical_failed * 100 / len(critical) if critical else 100
    deployment = payload.get("deploymentStatus", "FAIL")
    build = payload.get("buildStatus", "FAIL")

    reasons = []
    if build != "PASS":
        reasons.append(f"build status is {build}")
    if deployment != "PASS":
        reasons.append(f"deployment status is {deployment}")
    if total < 470:
        reasons.append(f"only {total} of 470 catalog cases were recorded")
    if executed == 0:
        reasons.append("no test cases were executed")
    if pass_rate < 95:
        reasons.append(f"pass percentage {pass_rate:.2f}% is below 95%")
    if critical_failure_rate > 5:
        reasons.append(
            f"critical test failure rate {critical_failure_rate:.2f}% exceeds 5%"
        )

    print(
        f"Cases={total}, executed={executed}, passed={passed}, failed={failed}, "
        f"pass={pass_rate:.2f}%, critical failures={critical_failed}/{len(critical)} "
        f"({critical_failure_rate:.2f}%), build={build}, deployment={deployment}"
    )
    if reasons:
        print("CI gate failed: " + "; ".join(reasons))
        return 1
    print("CI gate passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
