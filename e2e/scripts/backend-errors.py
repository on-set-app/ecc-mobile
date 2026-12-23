#!/usr/bin/env python3
"""After a failed flow: the local backend's warnings, errors and 4xx/5xx answers during that try.

  backend-errors.py BACKEND_LOG START_BYTE

Reads the backend log from START_BYTE (its size when the try began) and prints one short line
per request the backend refused or failed, and per warning or error it logged, so the job log
says what the server answered when a screen shows an error. Run artifacts can be hard to reach;
the job log is not. Query values that look like codes or tokens are masked (demo data only, but
no need to print them). At most the last 40 lines.
"""
import json
import re
import sys

ANSI = re.compile(r"\x1b\[[0-9;]*m")
LINE = re.compile(r"^\[(?P<time>[^\]]+)\]\s+(?P<level>[A-Z]+)\s+\(\d+\):\s+(?P<rest>.*)$")
SECRET_QUERY = re.compile(r"(?i)([?&](?:[^=&]*(?:token|code|key|secret|password|otp)[^=&]*)=)[^&]*")
NOISE = ("DEV OTP bypass",)
# The demo seed makes media rows without files (no ImageMagick on the Mac): those 404s are expected.
EXPECTED_404 = "/v1/media/dev/"
WANTED_LEVELS = {"WARN", "ERROR", "FATAL"}


def split_json(rest):
    start = rest.find(" {")
    if start < 0:
        return rest.strip(), {}
    try:
        return rest[:start].strip(), json.loads(rest[start + 1:])
    except ValueError:
        return rest.strip(), {}


def describe(line):
    match = LINE.match(ANSI.sub("", line).rstrip("\n"))
    if not match:
        return None
    msg, data = split_json(match["rest"])
    if any(msg.startswith(n) for n in NOISE):
        return None
    status = (data.get("res") or {}).get("statusCode")
    if match["level"] not in WANTED_LEVELS and not (isinstance(status, int) and status >= 400):
        return None
    req = data.get("req") or {}
    url = str(req.get("url", ""))
    if status == 404 and url.startswith(EXPECTED_404):
        return None
    clock = match["time"].split(" ")[1] if " " in match["time"] else match["time"]
    parts = [clock, match["level"], msg]
    if req.get("method") or url:
        masked = SECRET_QUERY.sub(lambda m: m.group(1) + "***", url)
        parts.append((str(req.get("method", "")) + " " + masked).strip())
    if status is not None:
        parts.append(f"-> {status}")
    err = data.get("err") or {}
    for key in ("type", "code", "message"):
        if err.get(key):
            parts.append(f"{key}={err[key]}")
    for key in ("code", "reason"):
        if isinstance(data.get(key), str):
            parts.append(f"{key}={data[key]}")
    return " ".join(str(p) for p in parts)[:400]


def main():
    path, start = sys.argv[1], int(sys.argv[2] or 0)
    try:
        with open(path, "rb") as log:
            log.seek(start)
            text = log.read().decode("utf-8", "replace")
    except OSError as error:
        print(f"(no backend log: {error})")
        return
    found = [d for d in (describe(l) for l in text.splitlines()) if d]
    print("--- the backend's warnings, errors and refusals during this try ---")
    if not found:
        print("(none)")
    for line in found[-40:]:
        print(line)


if __name__ == "__main__":
    main()
