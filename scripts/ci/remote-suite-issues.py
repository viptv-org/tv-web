import argparse
import json
import os
from pathlib import Path
import re
import subprocess

ISSUE_LABELS = ("bug", "needs-triage")
ISSUE_TITLE = "Remote browser suite failed"
ANSI = re.compile(r"\x1b\[[0-9;]*m")


def first_line(message: str) -> str:
    for line in ANSI.sub("", message or "").splitlines():
        text = line.strip()
        if text and not text.startswith(("Error:", "expect(", "Call Log:", "at ")):
            return text[:300]
    return ""


def collect_failures(directory: Path):
    failures = {}
    for path in sorted(directory.rglob("*.json")):
        try:
            report = json.loads(path.read_text())
        except (OSError, json.JSONDecodeError):
            continue
        if not isinstance(report, dict) or "suites" not in report:
            continue
        def walk(suite):
            for spec in suite.get("specs", []):
                for test in spec.get("tests", []):
                    for result in test.get("results", []):
                        if result.get("status") not in ("failed", "timedOut", "interrupted"):
                            continue
                        errors = result.get("errors") or []
                        message = first_line(errors[0].get("message", "") if errors else "")
                        file = spec.get("file") or suite.get("file") or "unknown"
                        key = f"{file} :: {spec.get('title', 'unknown')}"
                        failures.setdefault(key, {"file": file, "title": spec.get("title", "unknown"), "message": message})
            for child in suite.get("suites", []):
                walk(child)
        for suite in report.get("suites", []):
            walk(suite)
    return dict(sorted(failures.items()))


def summary(failures, heading):
    lines = [f"## {heading}", ""]
    if failures:
        lines += ["| Spec | Test | First failure |", "| --- | --- | --- |"]
        for item in failures.values():
            lines.append(
                f"| `{item['file']}` | {item['title']} | {item['message'].replace('|', '/')} |"
            )
    else:
        lines.append("No browser tests failed.")
    return "\n".join(lines) + "\n"


def write_summary(text):
    print(text)
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as stream:
            stream.write(text)


def gh(*args):
    return subprocess.run(["gh", *args], check=True, text=True, capture_output=True).stdout


def file_issue(failures, repository, run_url, run_result):
    title = ISSUE_TITLE
    found = json.loads(gh("issue", "list", "-R", repository, "--state", "open", "--search",
                          f'"{title}" in:title', "--json", "number,title"))
    existing = next((issue["number"] for issue in found if issue["title"] == title), None)
    detail = summary(failures, "Remote browser suite failures")
    if existing:
        gh("issue", "comment", str(existing), "-R", repository, "--body",
           f"Still failing in {run_url} (`{run_result}`).\n\n{detail}")
    else:
        gh("issue", "create", "-R", repository, "--title", title, "--body",
           f"Failed in {run_url} (`{run_result}`).\n\n{detail}"
           "The daily and manual complete remote browser suite is `.github/workflows/remote-suite.yml`; "
           "fix the failures or stale assertions, then close this issue.",
           *[arg for label in ISSUE_LABELS for arg in ("--label", label)])


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=("summary", "file-issues"))
    parser.add_argument("--results", type=Path, required=True)
    parser.add_argument("--run-result", default="success")
    parser.add_argument("--heading", default="Complete remote browser suite")
    parser.add_argument("--repository")
    parser.add_argument("--run-url")
    args = parser.parse_args()
    failures = collect_failures(args.results)
    if args.run_result != "success" and not failures:
        failures["workflow :: setup"] = {
            "file": "workflow",
            "title": "Suite failed before Playwright produced test results",
            "message": f"The complete remote browser workflow finished with result {args.run_result}.",
        }
    if args.action == "summary":
        write_summary(summary(failures, args.heading))
    elif failures or args.run_result != "success":
        repository = args.repository or os.environ["GITHUB_REPOSITORY"]
        run_url = args.run_url or (
            f"{os.environ['GITHUB_SERVER_URL']}/{os.environ['GITHUB_REPOSITORY']}/actions/runs/{os.environ['GITHUB_RUN_ID']}"
        )
        write_summary(summary(failures, args.heading))
        file_issue(failures, repository, run_url, args.run_result)
