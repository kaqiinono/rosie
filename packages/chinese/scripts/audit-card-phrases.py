#!/usr/bin/env python3
"""Audit flash-card phrase coverage for every lesson in one or more Chinese books."""
from __future__ import annotations

import argparse
import json
import re
from collections import defaultdict
from pathlib import Path

from card_phrase_rules import NO_COMPOUND_REQUIRED, phrase_text, valid_example

PKG = Path(__file__).resolve().parents[1]


def load_json_export(path: Path, const_name: str):
    text = path.read_text(encoding="utf-8")
    match = re.search(rf"export const {const_name}.*?= (\[.*\])\n", text, re.S)
    if not match:
        raise SystemExit(f"cannot parse {path}")
    return json.loads(match.group(1))


def audit_book(book_slug: str) -> tuple[int, int, int, int, int, list[str]]:
    data_dir = PKG / "src" / "utils" / book_slug
    chars = load_json_export(data_dir / "chars.ts", "CHARS")
    groups = load_json_export(data_dir / "lesson-chars.ts", "LESSON_CHARS")
    lesson_phrases = load_json_export(data_dir / "phrases.ts", "PHRASES")
    profiles = {row["char"]: row for row in chars}
    used_chars = {
        char
        for group in groups
        for char in group.get("recognize", []) + group.get("write", [])
    }
    generated_phrases: dict[str, set[str]] = defaultdict(set)
    issues: list[str] = []
    for row in chars:
        char = row["char"]
        for item in row.get("phrases", []):
            phrase = phrase_text(item)
            if not phrase:
                issues.append(f"{book_slug}/{char} empty-card-phrase: {item!r}")
                continue
            if phrase in generated_phrases[char]:
                issues.append(f"{book_slug}/{char} duplicate-card-phrase: {phrase}")
            generated_phrases[char].add(phrase)
    for row in lesson_phrases:
        phrase = row["phrase"].strip()
        if len(phrase) == 2:
            for char in phrase:
                if char in used_chars:
                    generated_phrases[char].add(phrase)
    card_count = 0
    missing_profile_count = 0
    missing_phrase_count = 0
    unrelated_phrase_count = 0

    for group in groups:
        lesson_chars = list(dict.fromkeys(group.get("recognize", []) + group.get("write", [])))
        if not lesson_chars:
            continue
        card_count += len(lesson_chars)
        missing_profiles: list[str] = []
        missing_phrases: list[str] = []
        unrelated_phrases: list[str] = []

        for char in lesson_chars:
            profile = profiles.get(char)
            if profile is None:
                missing_profiles.append(char)
                continue
            phrases = sorted(generated_phrases[char])
            if not phrases and f"{book_slug}::{char}" not in NO_COMPOUND_REQUIRED:
                missing_phrases.append(char)
            for phrase in phrases:
                if not valid_example(char, phrase):
                    unrelated_phrases.append(f"{char}→{phrase}")

        prefix = f"{book_slug}/{group['lessonKey']}《{group['lessonTitle']}》"
        if missing_profiles:
            missing_profile_count += len(missing_profiles)
            issues.append(f"{prefix} missing-profile: {' '.join(missing_profiles)}")
        if missing_phrases:
            missing_phrase_count += len(missing_phrases)
            issues.append(f"{prefix} missing-phrases: {' '.join(missing_phrases)}")
        if unrelated_phrases:
            unrelated_phrase_count += len(unrelated_phrases)
            issues.append(f"{prefix} invalid-card-phrase: {' '.join(unrelated_phrases)}")

    return (
        len(groups),
        card_count,
        missing_profile_count,
        missing_phrase_count,
        unrelated_phrase_count,
        issues,
    )


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("books", nargs="*", default=["g1b", "g2a", "g2b"])
    args = parser.parse_args()

    all_issues: list[str] = []
    for book in args.books:
        (
            lesson_count,
            card_count,
            missing_profile_count,
            missing_phrase_count,
            unrelated_phrase_count,
            issues,
        ) = audit_book(book)
        all_issues.extend(issues)
        affected_lessons = len({issue.split(" ", 1)[0] for issue in issues})
        print(
            f"[{book}] lessons={lesson_count} cards={card_count} "
            f"affected_lessons={affected_lessons} missing_profiles={missing_profile_count} "
            f"missing_phrases={missing_phrase_count} unrelated_phrases={unrelated_phrase_count}"
        )

    if all_issues:
        print("\nDETAILS:")
        for issue in all_issues:
            print(f" - {issue}")
        return 1

    print("\nOK: card examples and coverage checked")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
