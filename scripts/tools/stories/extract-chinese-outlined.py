#!/usr/bin/env python3
"""Extract chapter review drafts from the supplied Chinese story editions."""

import argparse
from collections import Counter
import json
from pathlib import Path
import re
import subprocess
import unicodedata

import pdfplumber
from pypdf import PdfReader


HAN = re.compile(r"[\u3400-\u9fff\uf900-\ufaff]")
CHAPTER = re.compile(r"^第[一二三四五六七八九十]+章\s*(.+)")
PART = re.compile(r"^第[一二三四五]部分")
GRIMM_NUMBER = re.compile(r"^(?:[园员圆猿源缘远苑愿怨]\s*){1,3}郾\s*")
SENTENCE_END = re.compile(r"[。！？!?；;…]”?’?$")
LATIN = re.compile(r"[A-Za-zÀ-ɏ]+(?:['’][A-Za-zÀ-ɏ]+)*")

EDITION = {
    'andersen': ('安徒生童话', '安徒生（著） · 叶君健（译）', 10, 286, 34,
                 '从打火匣到丑小鸭，读安徒生笔下的奇遇，发现平凡事物里藏着的想象和感情。'),
    'grimm': ('格林童话全集（经典插图版）', '雅各布·格林、威廉·格林（著） · 杨武能（译）', 7, 424, 222,
              '公主、动物和普通人走进魔法森林，在一个个德国民间故事里遇见意想不到的挑战。'),
    'aesop': ('伊索寓言', '伊索（原著） · 崔钟雷（主编）', 8, 120, 65,
              '狐狸、乌鸦和许多有趣的角色用短小的故事，邀请我们想一想自己的选择。'),
    'magic-house': ('最神奇的小屋', '曹晖', 19, 139, 26,
                    '童话作家每每和小伙伴走进钟里的小屋。这里会收留来访者，也会讲出他们各自的故事。'),
    'helen-keller': ('假如给我三天光明（注音版）', '海伦·凯勒（著） · 朱波（改编）', 10, 224, 52,
                     '海伦在莎利文老师的帮助下学习语言，逐渐认识世界，并想象如果能看见三天，会怎样度过。'),
}


def normalized_heading(text):
    text = re.sub(r"\[\d+\]", '', unicodedata.normalize('NFKC', text))
    return re.sub(r"[\W_摇]", '', text)


def grimm_page_lines(path):
    # This edition paints punctuation separately, so the PDF stream can return it before
    # the dialogue even when it appears after the speaker. Restore visual order per row.
    pages = []
    with pdfplumber.open(path) as pdf:
        for page in pdf.pages:
            rows = []
            for character in sorted(page.chars, key=lambda item: (item['top'], item['x0'])):
                if not rows or character['top'] - rows[-1][0]['top'] > 3:
                    rows.append([])
                rows[-1].append(character)
            lines = []
            for row in rows:
                ordered = sorted(row, key=lambda item: item['x0'])
                line = ' ' * max(0, round(ordered[0]['x0'] / 4))
                last_right = ordered[0]['x0']
                for character in ordered:
                    if character['x0'] - last_right > 3:
                        line += ' '
                    line += character['text']
                    last_right = character['x1']
                lines.append(line)
            pages.append(lines)
            page.close()
    return pages


def page_lines(path, profile):
    if profile == 'grimm':
        return grimm_page_lines(path)
    text = subprocess.check_output(['pdftotext', '-layout', str(path), '-']).decode('utf-8')
    return [page.splitlines() for page in text.split('\f')]


def outline_items(reader, nodes=None, depth=0):
    for item in reader.outline if nodes is None else nodes:
        if isinstance(item, list):
            yield from outline_items(reader, item, depth + 1)
        else:
            page = reader.get_destination_page_number(item)
            if page is not None and page >= 0:
                yield depth, item.title, page + 1


def plain_line(raw):
    text = re.sub(r'\[\d+\]', '', unicodedata.normalize('NFC', raw.strip()))
    text = re.sub(r'(?<=[A-Za-z])\s+(?=[A-Za-z])', '\u00a0', text)
    return re.sub(r'[^\S\u00a0]+', '', text).replace('\u00a0', ' ')


def excluded_line(raw, profile):
    line = raw.strip()
    if not line or re.fullmatch(r'·?\d+·?', line) or 'pdfFactory' in line:
        return True
    if re.match(r'^\[\d+\]', line):
        return True
    normalized = normalized_heading(line)
    if profile == 'magic-house':
        return normalized in ('最小屋', '神奇的', '最神奇的小屋')
    if profile == 'grimm':
        return normalized in ('儿童和家庭童话', '儿童宗教传说', '补遗') or line == '\ue012'
    if profile == 'helen-keller':
        return ('Jiaru Geiwo Santian Guangming' in line or PART.match(normalized)
                or normalized in ('假如给我三天光明', '新课标小学语文阅读丛书', '莎利文老师的故事'))
    return False


def outlined_heading(lines, profile, title, cursor):
    if profile == 'aesop':
        # A decorative drop cap can appear only in the image. Retain the outline title,
        # and remove only the adjacent design lettering made from its remaining characters.
        start = next(index for index, line in enumerate(lines) if not excluded_line(line, profile))
        end = start
        while end < len(lines):
            label = lines[end].strip()
            if not label:
                end += 1
                continue
            compact = normalized_heading(label)
            if not compact or not all(char in title for char in compact):
                break
            end += 1
        if end == start:
            raise ValueError(f'找不到寓言标题 {title}')
        return start, end, title

    target = normalized_heading(title)
    for index in range(cursor, len(lines)):
        line = lines[index].strip().lstrip('\ue012 ')
        if profile == 'grimm' and not GRIMM_NUMBER.match(line):
            continue
        printed = GRIMM_NUMBER.sub('', line).replace('鄄', '—')
        key = normalized_heading(printed)
        if profile == 'grimm' and not key:
            next_line = next((i for i in range(index + 1, len(lines)) if lines[i].strip()), index)
            if normalized_heading(lines[next_line]) == target:
                return index, next_line + 1, title.replace('鄄', '—')
            continue
        if key == target or (profile == 'grimm' and target.startswith(key) and key):
            if profile == 'grimm' and key != target:
                next_line = next((i for i in range(index + 1, len(lines)) if lines[i].strip()), index)
                if key + normalized_heading(lines[next_line]) == target:
                    return index, next_line + 1, title.replace('鄄', '—')
            if profile == 'grimm' and key != target and target != key + '儿':
                continue
            return index, index + 1, title.replace('鄄', '—') if profile == 'grimm' else title
        if profile == 'grimm' and (key, target) in (
            ('亨塞尔与格莱特', '亨塞尔与格菜特'), ('汉斯我的刺猬', '汉斯鄄我的刺猬'),
        ):
            return index, index + 1, plain_line(printed)
    raise ValueError(f'找不到正文标题 {title}')


def chapter_boundaries(path, pages, profile, first, last):
    boundaries = []
    if profile == 'helen-keller':
        for page in pages[5:9]:
            for line in page:
                match = CHAPTER.match(line.strip())
                if not match or '\b' not in match[1]:
                    continue
                title, destination = match[1].split('\b', 1)
                page_number = int(re.search(r'\d+\s*$', destination)[0]) + 9
                lines = pages[page_number - 1]
                start = next(index for index, raw in enumerate(lines) if CHAPTER.match(raw.strip()))
                end = start + 1
                while end < len(lines) and not LATIN.search(lines[end]):
                    if HAN.search(lines[end]):
                        break_title = plain_line(lines[end])
                        if normalized_heading(title).endswith(normalized_heading(break_title)):
                            end += 1
                    else:
                        end += 1
                        continue
                    break
                boundaries.append((page_number, start, end, plain_line(title).rstrip('·')))
        return boundaries

    reader = PdfReader(path)
    cursor_by_page = {}
    for depth, title, page in outline_items(reader):
        if not first <= page <= last or (profile == 'grimm' and depth != 1):
            continue
        if profile == 'grimm':
            title = re.sub(r'^\d+\.\s*', '', title)
        start, end, title = outlined_heading(pages[page - 1], profile, title, cursor_by_page.get(page, 0))
        cursor_by_page[page] = end
        boundaries.append((page, start, end, title))
    return boundaries


def authored_pinyin(text, syllables):
    marks = [None] * len(text)
    positions = [index for index, char in enumerate(text) if HAN.match(char)]
    if syllables and len(syllables) == len(positions):
        for position, syllable in zip(positions, syllables):
            marks[position] = syllable
    return marks


def rows_from_page(lines, profile):
    pending = []
    syllables = []
    rows = []
    for line in lines:
        if excluded_line(line, profile):
            continue
        indent = len(line) - len(line.lstrip())
        if profile != 'helen-keller':
            if profile == 'grimm':
                # The book uses a font-coded 摇 glyph for spacing in inset verse.
                # Strip groups of that glyph while keeping the actual word 摇摇.
                line = re.sub(r'(?:摇[ \t]+){2,}', '', line)
                line = line.replace('汉斯鄄我的刺猬', '汉斯—我的刺猬')
            rows.append((indent, plain_line(line), []))
        elif HAN.search(line):
            pending.append((indent, plain_line(line)))
        elif LATIN.search(line):
            if pending:
                rows.append((pending[0][0], ''.join(text for _, text in pending), syllables))
                pending = []
            syllables = LATIN.findall(unicodedata.normalize('NFC', line))
    if pending:
        rows.append((pending[0][0], ''.join(text for _, text in pending), syllables))
    return rows


def chapter_paragraphs(pages, profile, section, following):
    first, _, body, _ = section
    last, stop, _, _ = following
    paragraphs = []
    annotations = []
    for page in range(first, last + 1):
        lines = pages[page - 1][body if page == first else 0:stop if page == last else None]
        rows = rows_from_page(lines, profile)
        insets = Counter(indent for indent, text, _ in rows if len(text) > 10)
        baseline = min((indent for indent, count in insets.items() if count > 1), default=min(insets, default=0))
        for indent, text, syllables in rows:
            if not text:
                continue
            marks = authored_pinyin(text, syllables) if profile == 'helen-keller' else []
            if not paragraphs or (indent > baseline and SENTENCE_END.search(paragraphs[-1])):
                paragraphs.append(text)
                annotations.append(marks)
            else:
                paragraphs[-1] += text
                annotations[-1].extend(marks)
    return paragraphs, annotations


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('profile', choices=EDITION)
    parser.add_argument('pdf', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    title, author, first, last, expected, description = EDITION[args.profile]
    pages = page_lines(args.pdf, args.profile)
    boundaries = chapter_boundaries(args.pdf, pages, args.profile, first, last)
    if len(boundaries) != expected or boundaries != sorted(boundaries):
        raise ValueError(f'{title} 章节数或顺序不符：提取 {len(boundaries)} 章，预期 {expected} 章')
    chapters = []
    following = boundaries[1:] + [(last, len(pages[last - 1]), 0, '')]
    for number, (section, next_section) in enumerate(zip(boundaries, following), 1):
        paragraphs, annotations = chapter_paragraphs(pages, args.profile, section, next_section)
        if not paragraphs:
            raise ValueError(f'{title} 第 {number} 章没有提取到正文')
        chapter = dict(key=f'ch{number:03}', number=number, title=section[3], paragraphs=paragraphs, glossary=[])
        if args.profile == 'helen-keller':
            chapter['pinyin'] = annotations
        chapters.append(chapter)
    args.output.write_text(json.dumps(dict(title=title, author=author, description=description, chapters=chapters),
                                      ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'{title}\t{len(chapters)} 章\tPDF {first}–{last} 页\t{args.output}')


if __name__ == '__main__':
    main()
