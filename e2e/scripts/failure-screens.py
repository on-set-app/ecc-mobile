"""Print each failed Maestro step and what was on screen when it failed.

Reads the debug output folders given as arguments (Maestro's --debug-output and
--test-output-dir) and, in every commands-*.json there, finds the steps whose status is
FAILED. A failure that carries the screen's view hierarchy (Maestro stores it with
"element not found" and assertion errors) is printed as the elements that hold text.
"""
import json
import os
import sys

KEYS = ("text", "accessibilityText", "hintText", "value", "resource-id")


def tree_in(value):
    """The first view hierarchy (a node with attributes and children) inside a JSON value."""
    if isinstance(value, dict):
        if "attributes" in value and "children" in value:
            return value
        for item in value.values():
            found = tree_in(item)
            if found is not None:
                return found
    elif isinstance(value, list):
        for item in value:
            found = tree_in(item)
            if found is not None:
                return found
    return None


def walk(node):
    attrs = node.get("attributes") or {}
    parts = [f"{k}={attrs[k]!r}" for k in KEYS if attrs.get(k)]
    if parts:
        disabled = " [disabled]" if attrs.get("enabled") == "false" else ""
        print(f"    {attrs.get('bounds', '')} {' '.join(parts)}{disabled}")
    for child in node.get("children") or []:
        walk(child)


def message_in(value):
    if isinstance(value, dict):
        for key in ("message", "localizedMessage", "detailMessage"):
            if isinstance(value.get(key), str):
                return value[key]
    return str(value)[:300] if value else ""


seen = set()
for root in sys.argv[1:]:
    for folder, _, files in os.walk(root):
        for name in sorted(files):
            if not (name.startswith("commands-") and name.endswith(".json")):
                continue
            path = os.path.join(folder, name)
            try:
                entries = json.load(open(path, encoding="utf-8"))
            except (OSError, ValueError):
                continue
            for entry in entries if isinstance(entries, list) else []:
                meta = entry.get("metadata") or {}
                if meta.get("status") != "FAILED":
                    continue
                command = json.dumps(entry.get("command"), ensure_ascii=False)[:240]
                key = (name, command)
                if key in seen:
                    continue
                seen.add(key)
                print(f"--- failed in {name[len('commands-'):-len('.json')]}: {command}")
                error = meta.get("error")
                if error:
                    print(f"    {message_in(error)}")
                tree = tree_in(meta)
                if tree is None:
                    print("    (no screen saved with this failure)")
                else:
                    walk(tree)
