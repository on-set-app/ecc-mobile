#!/usr/bin/env python3
"""Print the last steps of a failed Maestro flow from its output folders.

Usage: failed-steps.py <dir>... (the flow's --test-output-dir and --debug-output folders; Maestro
writes the step log to the first). Reads every commands-*.json under them and prints, oldest
first, the last 15 steps: status, how long each took, the step itself and any error. The run's
artifacts hold the same files; this puts them in the job log, next to the screen dump.
"""
import json
import pathlib
import sys

LAST = 15


def describe(command):
    if not isinstance(command, dict) or not command:
        return "?"
    name = next(iter(command))
    body = command[name]
    if isinstance(body, dict):
        body = {k: v for k, v in body.items() if v not in (None, False, [], {}, "")}
        for key in ("label", "description"):
            body.pop(key, None)
        text = json.dumps(body, ensure_ascii=False, separators=(",", ":"))
    else:
        text = json.dumps(body, ensure_ascii=False)
    if len(text) > 160:
        text = text[:157] + "..."
    return f"{name} {text}"


def main():
    steps = []
    paths = sorted(
        {path for arg in sys.argv[1:] for path in pathlib.Path(arg).rglob("commands-*.json")}
    )
    for path in paths:
        try:
            steps.extend(json.loads(path.read_text()))
        except (OSError, ValueError):
            continue
    if not steps:
        print("(no step log found)")
        return
    print("--- last steps ---")
    for step in steps[-LAST:]:
        meta = step.get("metadata") or {}
        status = meta.get("status", "?")
        duration = meta.get("duration")
        took = f"{duration / 1000:.1f}s" if isinstance(duration, (int, float)) else "-"
        print(f"{status:<10} {took:>7}  {describe(step.get('command'))}")
        error = meta.get("error")
        if error:
            message = error.get("message") if isinstance(error, dict) else str(error)
            print(f"{'':<19}{message}")


if __name__ == "__main__":
    main()
