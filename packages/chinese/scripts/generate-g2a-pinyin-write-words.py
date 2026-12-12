#!/usr/bin/env python3
"""二上扩词 PDF → 人工复核 CSV。只有 --publish 已签核.csv 会写入正式词库。"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import re
import subprocess
import unicodedata
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
PDF = ROOT / "docs/tmp/chinese/g2a-words.pdf"
OUT = Path(__file__).resolve().parents[1] / "src/utils/g2a/pinyin-write-words.ts"
DRAFT = ROOT / "scripts/tmp/g2a-words-review.csv"
RULES = Path(__file__).with_name("pinyin-word-readings.json")

NOISE = re.compile(r"更多免费|微信|vivian|vｉｖｉａｎ", re.I)
HAN = re.compile(r"[\u3400-\u9fff]+")
SYLLABLE = re.compile(r"[a-zāáǎàēéěèīíǐìōóǒòūúǔùüǖǘǚǜ]+")
SOURCE = ["PDF指纹", "教材指纹", "PDF页行词位", "原课号", "原词", "同页前置拼音行（未对齐）"]
HINTS = ["原库课次和读音（仅参考）", "校对提示"]
REVIEW = ["核定课次", "核定词", "核定拼音", "依据", "复核人", "复核日期", "结论"]


def source_rows() -> list[dict[str, str]]:
    # 课号只作为原卷定位。旧卷和新版教材的同号课不能直接对应。
    if not PDF.is_file():
        raise SystemExit(f"缺少原始练习卷 {PDF}，未生成或覆盖词表。请先补齐原卷。")
    text = subprocess.run(["pdftotext", str(PDF), "-"], check=True, capture_output=True,
                          encoding="utf-8").stdout
    pdf_hash = hashlib.sha256(PDF.read_bytes()).hexdigest()
    book = hashlib.sha256()
    for name in ("lesson-chars.ts", "lesson-passages.ts"):
        book.update(OUT.with_name(name).read_bytes())
    book_hash = book.hexdigest()
    rows = []
    active = False
    heading = ""
    for page, block in enumerate(text.split("\f"), 1):
        pinyin_lines = []
        for line_num, raw in enumerate(block.splitlines(), 1):
            line = unicodedata.normalize("NFC", raw.strip())
            if "新人教版二年级上册生字扩词答案" in line:
                active = True
                continue
            if not active or not line or NOISE.search(line) or line.startswith("新人教版"):
                continue
            if re.fullmatch(r"(?:识字\s*)?\d+", line):
                heading = line
                pinyin_lines = []
                continue
            if all(SYLLABLE.fullmatch(s.lower()) for s in line.split()):
                pinyin_lines.append(line)
                continue
            for match in HAN.finditer(line):
                location = f"p{page}-l{line_num}-c{match.start() + 1}"
                rows.append(dict(zip(SOURCE, [pdf_hash, book_hash, location, heading,
                                             match.group(), " | ".join(pinyin_lines)])))
            pinyin_lines = []
    if not rows:
        raise SystemExit("未提取到二上扩词答案，请核对 PDF 版次、页码和文字层。")
    return rows


def existing_words(path: Path) -> dict[tuple[str, str], str]:
    if path == OUT and not path.exists():
        return {}
    text = path.read_text(encoding="utf-8")
    rows = re.findall(r'lessonKey: "([^"]+)"[^\n]*?word: "([^"]+)", pinyin: "([^"]+)"', text)
    if not rows or len(rows) != text.count("lessonKey:"):
        raise SystemExit(f"无法完整读取现有词库 {path}，请检查字段格式。")
    return {(key, word): py for key, word, py in rows}


def draft(path: Path, rows: list[dict[str, str]], rules: dict) -> None:
    words = existing_words(OUT)
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("x", encoding="utf-8-sig", newline="") as file:
        writer = csv.DictWriter(file, fieldnames=SOURCE + HINTS + REVIEW)
        writer.writeheader()
        for row in rows:
            original = row["原词"]
            prior, notes = [], []
            for scope, excluded in rules["excludedDictation"].items():
                if scope.startswith("g2a/") and original in excluded:
                    notes.append(f"{scope} 已移出听写，{excluded[original]['source']}")
            for (key, word), py in words.items():
                scope = f"g2a/{key}"
                if rules["corrections"].get(scope, {}).get(original, original) != word:
                    continue
                prior.append(f"{key} {word} {py}")
                if word in rules["pending"].get(scope, {}):
                    notes.append(rules["pending"][scope][word])
                if word in rules["readings"].get(scope, {}):
                    notes.append(f"{key} {word} {rules['readings'][scope][word]}")
            writer.writerow({**row, HINTS[0]: " | ".join(prior), HINTS[1]: " | ".join(notes)})
    print(f"{len(rows)} 个原卷字词待审，正式词库未改动：{path}")


def aligned(word: str, py: str) -> bool:
    if not HAN.fullmatch(word) or len(word) < 2:
        return False
    i = 0
    for part in py.split(" "):
        if not SYLLABLE.fullmatch(part) or not re.search("[aeiouüāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]", part):
            return False
        i += 1
        if part.endswith("r") and not re.fullmatch("[eēéěè]r", part):
            if word[i:i + 1] != "儿":
                return False
            i += 1
    return i == len(word)


def publish(path: Path, source: list[dict[str, str]], rules: dict) -> None:
    with path.open(encoding="utf-8-sig", newline="") as file:
        reader = csv.DictReader(file)
        if reader.fieldnames != SOURCE + HINTS + REVIEW:
            raise SystemExit("复核表表头不匹配。")
        rows = list(reader)
    by_location = {r["PDF页行词位"]: r for r in rows}
    if len(by_location) != len(source) or len(rows) != len(source):
        raise SystemExit("复核表有重复行或缺行，请按原卷逐条核对。")

    raw = OUT.with_name("lesson-chars.ts").read_text(encoding="utf-8")
    lessons = {row["lessonKey"]: row for row in json.loads(raw.split(" = ", 1)[1])}
    teacher = existing_words(OUT.with_name("pinyin-write-words-teacher.ts"))
    textbook = existing_words(OUT.with_name("pinyin-write-words-textbook.ts"))
    entries = {}
    for original in source:
        location = original["PDF页行词位"]
        row = by_location.get(location)
        if not row or any(row[k] != original[k] for k in SOURCE):
            raise SystemExit(f"{location}：原卷或教材版本、定位、原文有变，请重新核对。")
        key, word, py, basis, reviewer, when, status = (
            unicodedata.normalize("NFC", (row[k] or "").strip()) for k in REVIEW
        )
        if status not in {"通过", "排除"} or not basis or not reviewer or not when:
            raise SystemExit(f"{location}：需填写依据、复核人、复核日期和通过或排除结论。")
        try:
            date.fromisoformat(when)
        except ValueError:
            raise SystemExit(f"{location}：复核日期请用 YYYY-MM-DD。")
        if status == "排除":
            continue
        if key not in lessons or not aligned(word, py):
            raise SystemExit(f"{location}：请核定课次、词形和整词读音（{key} {word} {py}）。")
        scope = f"g2a/{key}"
        if word in rules["excludedDictation"].get(scope, {}):
            raise SystemExit(f"{location}：{key}/{word} 已移出听写，请保留排除结论。")
        if (key, word) in textbook:
            raise SystemExit(f"{location}：{word} 已由教材词表补录，请排除重复拓展词。")
        if word in rules["corrections"].get(scope, {}):
            raise SystemExit(f"{location}：{word} 是已记录的误写，请重新核对原卷。")
        for expected in [rules["readings"].get(scope, {}).get(word), teacher.get((key, word)),
                         entries.get((key, word))]:
            if expected and expected != py:
                raise SystemExit(f"{location}：{key} {word} 的 {py} 与 {expected} 冲突，需复核。")
        entries[key, word] = py

    if not entries:
        raise SystemExit("复核表没有通过的词，不覆盖原词库。")
    # 文字层截断或漏掉某页时，不能把未提取出的旧词当成已获准删除。
    originals = {row["原词"] for row in source}
    for (key, word) in existing_words(OUT):
        corrections = rules["corrections"].get(f"g2a/{key}", {})
        if word not in originals and (key, word) not in entries and not any(
            before in originals and after == word for before, after in corrections.items()
        ):
            raise SystemExit(f"旧词 {key}/{word} 不在原卷提取结果中，请核实缺页、漏词或换版。")
    # 删除或改换归课必须同步更新校对依据，不能让再生成悄悄丢失已订正的词。
    for table in (rules["readings"], rules["pending"]):
        for scope, words in table.items():
            book, key = scope.split("/")
            if book == "g2a":
                for word in words:
                    if (key, word) not in entries and (key, word) not in teacher and (key, word) not in textbook:
                        raise SystemExit(f"缺少 {key}/{word}，请核实复核表和校对依据。")
    lines = [
        "// AUTO-GENERATED from docs/tmp/chinese/g2a-words.pdf answer section",
        "// 看拼音写词语 — 二年级上册",
        f"// PDF SHA-256: {source[0]['PDF指纹']}",
        f"// Review CSV SHA-256: {hashlib.sha256(path.read_bytes()).hexdigest()}",
        "",
        "import type { PinyinWriteWordEntry } from '../g1b/pinyin-write-words'",
        "",
        "export const PINYIN_WRITE_WORDS: PinyinWriteWordEntry[] = [",
    ]
    for (key, word), py in entries.items():
        lesson = lessons[key]
        title, unit = lesson["lessonTitle"], lesson["unit"]
        hold = ", pendingReview: true" if word in rules["pending"].get(f"g2a/{key}", {}) else ""
        lines.append(
            f'  {{ lessonKey: "{key}", lessonTitle: "{title}", unit: {unit}, word: "{word}", pinyin: "{py}"{hold} }},'
        )
    lines.extend(["]", f"// Total: {len(entries)} words"])
    OUT.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"写入 {len(entries)} 个词，待核登记仍保留：{OUT}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--draft", type=Path, default=DRAFT, help="另存新复核表，已有文件不覆盖")
    mode.add_argument("--publish", type=Path, help="使用逐行签核的复核表生成正式词库")
    args = parser.parse_args()
    rules = json.loads(RULES.read_text(encoding="utf-8"))
    rows = source_rows()
    if args.publish:
        publish(args.publish, rows, rules)
    else:
        draft(args.draft, rows, rules)


if __name__ == "__main__":
    main()
