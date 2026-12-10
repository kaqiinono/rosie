"""Write device-local recognition templates from the installed hanzi-writer-data package."""

import base64
import json
import math
import re
import shutil
from pathlib import Path

PACKAGE = Path(__file__).resolve().parents[1]
SOURCE = PACKAGE / "node_modules" / "hanzi-writer-data"
DEST = PACKAGE.parents[1] / "apps/web/public/chinese-handwriting"
SAMPLES = 6


def sample(stroke):
    lengths = [0.0]
    for a, b in zip(stroke, stroke[1:]):
        lengths.append(lengths[-1] + math.dist(a, b))
    points = []
    i = 1
    for j in range(SAMPLES):
        distance = lengths[-1] * j / (SAMPLES - 1)
        while i < len(lengths) - 1 and lengths[i] < distance:
            i += 1
        if not lengths[-1]:
            points.append(stroke[0])
            continue
        ratio = (distance - lengths[i - 1]) / (lengths[i] - lengths[i - 1] or 1)
        points.append([a + ratio * (b - a) for a, b in zip(stroke[i - 1], stroke[i])])
    return points


def encode(medians):
    points = [p for stroke in medians for p in sample(stroke)]
    xs, ys = zip(*points)
    scale = max(max(xs) - min(xs), max(ys) - min(ys), 1)
    xmid, ymid = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2
    raw = bytearray()
    for x, y in points:
        raw.extend([round(127.5 + 255 * (x - xmid) / scale),
                    round(127.5 - 255 * (y - ymid) / scale)])
    return base64.b64encode(raw).decode("ascii")


def main():
    # GB2312 level one supplies common competitors even for incorrect answers outside the books.
    chars = {bytes([row, col]).decode("gb2312", errors="ignore")
             for row in range(0xB0, 0xD8) for col in range(0xA1, 0xFF)}
    for book in ["g1b", "g2a", "g2b"]:
        for src in (PACKAGE / "src/utils" / book).glob("*.ts"):
            chars.update(re.findall(r"[\u3400-\u9fff]", src.read_text()))
    entries = {}
    for char in sorted(chars):
        template = SOURCE / f"{char}.json"
        if char and template.exists():
            entries[char] = encode(json.loads(template.read_text())["medians"])
    DEST.mkdir(parents=True, exist_ok=True)
    data = {
        "notice": "2026-12-10: Arphic font stroke medians from Make Me a Hanzi / hanzi-writer-data 2.0.1, resampled and quantized for local handwriting recognition. Copyright (C) 1999 Arphic Technology Co., Ltd. Distributed under the Arphic Public License (ARPHICPL.TXT), without warranty.",
        "entries": entries,
    }
    (DEST / "medians-v1.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")
    shutil.copyfile(SOURCE / "ARPHICPL.TXT", DEST / "ARPHICPL.TXT")


if __name__ == "__main__":
    main()
