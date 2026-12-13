"""Select a 6.9-inch iPhone on the latest runtime supported by this Xcode."""
import json
import re
import subprocess

sdk = subprocess.check_output(["xcrun", "--sdk", "iphonesimulator", "--show-sdk-version"], text=True).strip()
major = int(sdk.split(".")[0])
devices = json.loads(subprocess.check_output(["xcrun", "simctl", "list", "-j", "devices", "available"]))["devices"]
names = ["iPhone 18 Pro Max", "iPhone 17 Pro Max", "iPhone 16 Pro Max", "iPhone 15 Pro Max"]
candidates = []
for runtime, phones in devices.items():
    match = re.fullmatch(r".*\.iOS-(\d+(?:-\d+)*)", runtime)
    if not match:
        continue
    version = tuple(map(int, match.group(1).split("-")))
    if version[0] > major:
        continue
    for phone in phones:
        if phone.get("isAvailable") and phone["name"] in names:
            candidates.append((version, -names.index(phone["name"]), phone["udid"]))
if not candidates:
    raise SystemExit("Нет доступного симулятора iPhone Pro Max для текущего Xcode.")
print(max(candidates)[2])
