"""Print the UDID of an available iPhone simulator on the newest installed iOS runtime."""
import json
import subprocess

PREFERRED = ["iPhone 17 Pro", "iPhone 17", "iPhone 16 Pro", "iPhone 16"]


def simctl(*args):
    out = subprocess.run(["xcrun", "simctl", "list", *args, "-j"], check=True, capture_output=True, text=True)
    return json.loads(out.stdout)


runtimes = [
    r for r in simctl("runtimes")["runtimes"]
    if r.get("isAvailable") and r["identifier"].startswith("com.apple.CoreSimulator.SimRuntime.iOS")
]
if not runtimes:
    raise SystemExit("no available iOS simulator runtime")
runtimes.sort(key=lambda r: [int(p) for p in r["version"].split(".")])
devices = simctl("devices", "available")["devices"]
for runtime in reversed(runtimes):
    phones = [d for d in devices.get(runtime["identifier"], []) if d["name"].startswith("iPhone")]
    if not phones:
        continue
    by_name = {d["name"]: d for d in phones}
    pick = next((by_name[n] for n in PREFERRED if n in by_name), phones[0])
    print(pick["udid"])
    raise SystemExit(0)
raise SystemExit("no iPhone simulator found")
