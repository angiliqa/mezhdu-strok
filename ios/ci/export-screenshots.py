"""Export real iPhone captures at their original size, without an alpha channel."""
import json
import re
import subprocess
import sys
from pathlib import Path

source, output = map(Path, sys.argv[1:])
output.mkdir(parents=True, exist_ok=True)
wanted = {"01-shelf", "02-diary", "03-finished"}
apple_sizes = {(1260, 2736), (1290, 2796), (1320, 2868)}
seen = set()
for test in json.loads((source / "manifest.json").read_text()):
    for item in test.get("attachments", []):
        suggested = item.get("suggestedHumanReadableName", "")
        name = next((name for name in wanted if suggested.startswith(name)), None)
        if name is None:
            continue
        file = source / item["exportedFileName"]
        info = subprocess.check_output(["sips", "-g", "pixelWidth", "-g", "pixelHeight", str(file)], text=True)
        width = int(re.search(r"pixelWidth: (\d+)", info)[1])
        height = int(re.search(r"pixelHeight: (\d+)", info)[1])
        if (width, height) not in apple_sizes:
            raise SystemExit(f"Неподходящий размер снимка {name}: {width} × {height}")
        subprocess.run(["sips", "-s", "format", "jpeg", "-s", "formatOptions", "best", str(file),
                        "--out", str(output / f"{name}.jpg")], check=True)
        seen.add(name)
if seen != wanted:
    raise SystemExit("Недостающие снимки: " + ", ".join(sorted(wanted - seen)))
