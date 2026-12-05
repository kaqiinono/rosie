#!/usr/bin/env python3
"""Print or download PDFs for public Smart Education documents."""

import argparse
import json
import os
import re
import shutil
import sys
from html import unescape
from http.client import HTTPException
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.parse import parse_qs, urljoin, urlsplit
from urllib.request import urlopen
from uuid import UUID


def resource_id(detail_url):
    url = urlsplit(unescape(detail_url.strip()).replace(r"\&", "&"))
    if url.scheme != "https" or url.hostname != "basic.smartedu.cn":
        raise ValueError("请传入国家中小学智慧教育平台的 HTTPS 详情页链接。")

    raw_id = parse_qs(url.query).get("contentId", [""])[0]
    try:
        return str(UUID(raw_id))
    except ValueError:
        raise ValueError("详情页链接缺少有效的 contentId。") from None


def decode_json(value):
    return json.loads(value) if isinstance(value, str) else value


def document_pdfs(content_id):
    metadata_url = (
        "https://s-file-1.ykt.cbern.com.cn/zxx/api_static/contents/"
        f"{content_id}.json"
    )
    with urlopen(metadata_url, timeout=15) as response:
        metadata = json.load(response)

    properties = decode_json(metadata["property_values"])
    document = decode_json(properties["source"]["value"])
    hosts = document.get("hosts") or []
    paths = [
        (path, file.get("size"))
        for file in document.get("files", [])
        if file.get("type") == "pdf"
        for path in file.get("file_urls", [])
        if path
    ]
    if not hosts or not paths:
        raise ValueError("资源元数据中没有可用的 PDF 地址。")

    base = hosts[0].rstrip("/") + "/"
    title = metadata.get("title") or content_id
    return title, [(urljoin(base, path), size) for path, size in paths]


def download_pdf(link, expected_size, target):
    if target.exists() or target.is_symlink():
        return False
    if urlsplit(link).scheme != "https":
        raise ValueError("PDF 链接不是 HTTPS 地址。")

    staged = None
    try:
        with urlopen(link, timeout=30) as response:
            header = response.read(1024)
            if not header.startswith(b"%PDF-"):
                raise ValueError("收到的内容不是 PDF。")
            if not isinstance(expected_size, int) or expected_size <= 0:
                expected_size = int(response.headers.get("Content-Length") or 0)
            with NamedTemporaryFile(dir=target.parent, suffix=".part", delete=False) as file:
                staged = Path(file.name)
                file.write(header)
                shutil.copyfileobj(response, file, length=1024 * 1024)
        if expected_size and staged.stat().st_size != expected_size:
            raise ValueError("PDF 大小与来源记录不符，下载未保存。")
        try:
            os.link(staged, target)
        except FileExistsError:
            return False
        return True
    finally:
        if staged is not None:
            staged.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description="提取或下载智慧教育平台公开文档的 PDF。")
    parser.add_argument("url", nargs="?", help="完整详情页 URL，请用引号包起来")
    parser.add_argument("--input", type=Path, help="链接列表文件，每行一个详情页 URL")
    parser.add_argument("--download-dir", type=Path, help="保存 PDF 的目录")
    args = parser.parse_args()
    if (args.url is None) == (args.input is None):
        parser.error("请提供一条详情页 URL 或用 --input 指定链接文件。")

    try:
        urls = [args.url] if args.input is None else [
            line.strip() for line in args.input.read_text(encoding="utf-8-sig").splitlines()
            if line.strip() and not line.lstrip().startswith("#")
        ]
        if not urls:
            parser.error("链接列表为空。")
        if args.download_dir is not None:
            args.download_dir.mkdir(parents=True, exist_ok=True)
    except (OSError, UnicodeError) as error:
        parser.exit(1, f"读取链接文件或创建下载目录失败：{error}\n")

    failed = False
    for url in dict.fromkeys(urls):
        try:
            title, pdfs = document_pdfs(resource_id(url))
            for index, (link, size) in enumerate(pdfs, start=1):
                if args.download_dir is None:
                    print(link)
                    continue
                stem = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", title).strip(" .") or "文档"
                suffix = f"-{index}" if len(pdfs) > 1 else ""
                target = args.download_dir / f"{stem}{suffix}.pdf"
                if download_pdf(link, size, target):
                    print(target)
                else:
                    print(f"已存在，跳过 {target}", file=sys.stderr)
        except (json.JSONDecodeError, KeyError, TypeError):
            failed = True
            print(f"资源元数据格式无法识别：{url}", file=sys.stderr)
        except (HTTPException, OSError, ValueError) as error:
            failed = True
            print(f"处理失败：{url}\n{error}", file=sys.stderr)
    return int(failed)


if __name__ == "__main__":
    sys.exit(main())
