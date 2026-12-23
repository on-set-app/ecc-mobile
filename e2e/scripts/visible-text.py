"""Read `maestro hierarchy` JSON on stdin and print the elements that carry text, one per line."""
import json
import sys

KEYS = ("text", "accessibilityText", "hintText", "value", "resource-id")


def walk(node, depth=0):
    attrs = node.get("attributes") or {}
    parts = [f"{k}={attrs[k]!r}" for k in KEYS if attrs.get(k)]
    if parts:
        flags = "".join(f" [{f}]" for f in ("selected", "checked", "focused") if attrs.get(f) == "true")
        disabled = " [disabled]" if attrs.get("enabled") == "false" else ""
        print(f"{attrs.get('bounds', '')} {' '.join(parts)}{flags}{disabled}")
    for child in node.get("children") or []:
        walk(child, depth + 1)


raw = sys.stdin.read()
start = raw.find("{")
if start < 0:
    print(raw.strip() or "(no hierarchy)")
    raise SystemExit(0)
print("--- visible elements ---")
walk(json.loads(raw[start:]))
