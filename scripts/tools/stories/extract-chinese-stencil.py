#!/usr/bin/env python3
"""Recover the Chinese text, punctuation and pinyin in the supplied 21st Century editions."""

import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import re

import pdfplumber
from PIL import Image


HAN = re.compile(r"[\u3400-\u9fff\U00020000-\U0003134f]")
PINYIN = re.compile(r"[a-zāáǎàēéěèīíǐìōóǒòūúǔùüǖǘǚǜńňǹḿ]{1,6}")
PUNCTUATION = set("，。 ”“、？！：；‘’·（）《》—…①②ⅠⅡⅢⅣ".replace(" ", ""))
NUMBERS = "零一二三四五六七八九"
SYLLABLE_GAPS = (2.5, 2.1, 1.9, 1.75, 2.8, 3.1, 3.4)


def rows(characters):
    grouped = []
    for character in sorted(characters, key=lambda item: (item['top'], item['x0'])):
        if not grouped or character['top'] - grouped[-1][0]['top'] > 2.2:
            grouped.append([])
        grouped[-1].append(character)
    return [sorted(row, key=lambda item: item['x0']) for row in grouped]


def body_character(character):
    font = character['fontname'].split('+')[-1]
    size = round(character['size'], 1)
    return (18.5 < size <= 21 and any(name in font.lower() for name in ('kaiti', 'timesnewroman', 'kodchiang'))
            or 17 < size < 19 and font == 'STFangsong')


def image_masks(images, objects, glyphs):
    for image in images:
        if not image['imagemask']:
            continue
        stream = image['stream']
        if stream.objid not in objects:
            width, height = image['srcsize']
            data = stream.get_data()[:((width + 7) // 8) * height]
            bitmap = Image.frombytes('1', (width, height), data).convert('L')
            fingerprint = hashlib.sha256(bitmap.tobytes()).hexdigest()[:10]
            objects[stream.objid] = (fingerprint, glyphs.get(fingerprint))
        fingerprint, text = objects[stream.objid]
        yield (text, image['x0'], image['top'], image['x1'], image['bottom'], fingerprint)


def drawn_punctuation(page):
    for rectangle in page.rects:
        if rectangle['non_stroking_color'] == 0 and 0.6 < rectangle['height'] < 1.4 and 16 < rectangle['width'] < 42:
            text = '——' if rectangle['width'] > 28 else '—'
            yield (text, rectangle['x0'], rectangle['top'], rectangle['x1'], rectangle['bottom'], '')

    dots = sorted((curve for curve in page.curves if curve['non_stroking_color'] == 0
                   and 1.5 < curve['height'] < 2.4 and 1.5 < curve['width'] < 2.6),
                  key=lambda curve: (round(curve['top'], 1), curve['x0']))
    groups = []
    for dot in dots:
        if not groups or abs(dot['top'] - groups[-1][-1]['top']) > 0.25 or dot['x0'] - groups[-1][-1]['x1'] > 4:
            groups.append([])
        groups[-1].append(dot)
    for group in groups:
        if len(group) in (3, 6):
            first, last = group[0], group[-1]
            yield ('…' * (len(group) // 3), first['x0'], first['top'], last['x1'], last['bottom'], '')


def is_punctuation(text):
    return bool(text) and all(character in PUNCTUATION for character in text)


def heading(characters, masks, number):
    title = [c for c in characters if 25 < c['size'] < 35
             and any(name in c['fontname'] for name in ('YouYuan', 'Yuanti', 'TimesNewRoman'))]
    tens, ones = divmod(number, 10)
    marker = (NUMBERS[tens] if tens > 1 else '') + ('十' if tens else '') + (NUMBERS[ones] if ones else '')
    prefix = sorted((c for c in title if c['x0'] < 200 and c['text'] in NUMBERS + '十'),
                    key=lambda c: c['x0'])[:len(marker)]
    if ''.join(c['text'] for c in prefix) != marker:
        return ''
    pieces = []
    for row in rows(c for c in title if c not in prefix):
        y = row[0]['top']
        characters = [(c['x0'], c['text']) for c in row]
        characters.extend((x, text) for text, x, top, *_ in masks if is_punctuation(text)
                          and y - 3 < top < y + 28 and row[0]['x0'] - 22 < x < row[-1]['x1'] + 32)
        pieces.extend(text for _, text in sorted(characters))
    return ''.join(pieces)


def syllables_for(letters, count):
    for gap in SYLLABLE_GAPS:
        groups = []
        last_end = float('-inf')
        for letter, x, end in letters:
            if x - last_end > gap:
                groups.append(letter)
            else:
                groups[-1] += letter
            last_end = end
        if len(groups) == count and all(PINYIN.fullmatch(group) for group in groups):
            return groups
    return []


def body_line(row, masks, next_y, unknown):
    y = row[0]['top']
    marks, letters = [], []
    for text, x, top, end, bottom, fingerprint in masks:
        if not y - 19 < top < min(y + 25, next_y - 19):
            continue
        if is_punctuation(text):
            if top >= y - 2 and row[0]['x0'] - 24 <= x <= row[-1]['x1'] + 55:
                marks.append((x, text, None))
        elif text and bottom < y - 0.8:
            letters.append((text, x, end))
        elif text is None:
            unknown[fingerprint] += 1

    han_positions = [index for index, character in enumerate(row) if HAN.search(character['text'])]
    syllables = syllables_for(letters, len(han_positions))
    readings = dict(zip(han_positions, syllables))
    records = [(c['x0'], c['text'], readings.get(i)) for i, c in enumerate(row)] + marks
    ordered = sorted(records, key=lambda record: record[0])
    text = ''.join(value for _, value, _ in ordered)
    pinyin = [reading if offset == 0 else None for _, value, reading in ordered
              for offset in range(len(value.encode('utf-16-le')) // 2)]
    return text, pinyin, len(han_positions), len(syllables)


def extract(path, first_page, last_page, expected_count, glyphs):
    objects, chapters, blank_pages = {}, [], []
    unknown = Counter()
    han_count = annotated = 0
    with pdfplumber.open(path, pages=range(first_page, last_page + 1)) as pdf:
        for page in pdf.pages:
            characters = [c for c in page.chars if c['text'].strip()]
            masks = sorted([*image_masks(page.images, objects, glyphs), *drawn_punctuation(page)], key=lambda mark: mark[1])
            body = rows(c for c in characters if body_character(c))
            title = heading(characters, masks, len(chapters) + 1)
            if title:
                number = len(chapters) + 1
                chapters.append({'key': f'ch{number:03d}', 'number': number, 'title': title,
                                 'start': page.page_number, 'paragraphs': [], 'pinyin': [], 'glossary': []})
            if not body:
                blank_pages.append(page.page_number)
            if body and not chapters:
                raise ValueError(f'第 {page.page_number} 页正文前没有章节标题。')
            for index, row in enumerate(body):
                if not any(HAN.search(c['text']) for c in row):
                    continue
                next_y = body[index + 1][0]['top'] if index + 1 < len(body) else float('inf')
                text, pinyin, count, recovered = body_line(row, masks, next_y, unknown)
                chapter = chapters[-1]
                indent = round(row[0]['x0'])
                if not chapter['paragraphs'] or 133 <= indent <= 157:
                    chapter['paragraphs'].append(text)
                    chapter['pinyin'].append(pinyin)
                else:
                    chapter['paragraphs'][-1] += text
                    chapter['pinyin'][-1].extend(pinyin)
                han_count += count
                annotated += recovered
            page.close()

    if len(chapters) != expected_count or any(not chapter['paragraphs'] for chapter in chapters):
        raise ValueError(f'章节检查失败，期望 {expected_count} 章，得到 {len(chapters)} 章。')
    if unknown:
        raise ValueError(f'正文范围有未识别的图形字形 {dict(unknown)}')
    return chapters, {'blankPages': blank_pages, 'han': han_count, 'sourcePinyin': annotated}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('input', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--first-page', type=int, required=True)
    parser.add_argument('--last-page', type=int, required=True)
    parser.add_argument('--chapters', type=int, required=True)
    args = parser.parse_args()
    glyphs = json.loads(Path(__file__).with_name('chinese-stencil-glyphs.json').read_text(encoding='utf-8'))
    chapters, audit = extract(args.input, args.first_page, args.last_page, args.chapters, glyphs)
    args.output.write_text(json.dumps({'chapters': chapters, 'audit': audit}, ensure_ascii=False), encoding='utf-8')
    print(json.dumps(audit, ensure_ascii=False))


if __name__ == '__main__':
    main()
