import json
import os
import sys
from pathlib import Path


results_path = Path(os.environ.get("TEST_RESULTS_DIR", "Test Results")) / "JSON" / "execution-results.json"
errors = []

if os.environ.get("BUILD_STATUS", "FAIL").upper() != "PASS":
    errors.append("Application build did not pass.")
if os.environ.get("DEPLOYMENT_STATUS", "FAIL").upper() != "PASS":
    errors.append("Live deployment verification did not pass.")

if not results_path.is_file():
    errors.append(f"Execution results are missing: {results_path}")
    payload = {}
    tests = []
else:
    with results_path.open(encoding="utf-8") as file:
        payload = json.load(file)
    tests = payload.get("tests", [])

if not tests:
    errors.append("No Selenium test cases were executed or recorded.")

critical = [test for test in tests if str(test.get("priority", "")).lower() == "critical"]
critical_failures = [test for test in critical if test.get("status") == "FAILED"]
blocked = [test for test in tests if test.get("status") == "BLOCKED"]
if blocked:
    errors.append(f"{len(blocked)} test case(s) were blocked; a blocked run is not a pass.")
if critical:
    failure_rate = len(critical_failures) / len(critical)
    if failure_rate > 0.05:
        errors.append(
            f"Critical test failure rate {failure_rate:.1%} exceeds the 5% threshold "
            f"({len(critical_failures)}/{len(critical)})."
        )

if errors:
    print("FAIL: " + " ".join(errors))
    sys.exit(1)

passed = sum(test.get("status") == "PASSED" for test in tests)
failed = sum(test.get("status") == "FAILED" for test in tests)
print(f"PASS: deployment verified; {passed} passed and {failed} non-critical tests failed.")
