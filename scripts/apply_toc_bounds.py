#!/usr/bin/env python3
"""把目录里有印刷页码的章写回 config/chapter.json 和书的 chapterIds。

不跑 OCR，不跑抽取，不改已经写出的 blocks / cards。
章界：physicalStart = 印刷页 + 现有 pageOffset；终点是下一章起点的前一物理页。
最后一章收到 PDF 最后一页。没有印刷页码的篇和章不写章界。
已有 ch03–ch07 的页码若和目录不一致，脚本停下，不覆盖。
"""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CHAPTER = ROOT / "config" / "chapter.json"
BOOKS = ROOT / "config" / "books.json"
TOC = ROOT / "data" / "toc" / "immunology-3rd.toc.json"
BOOK_ID = "immunology-3rd"

# 目录槽位里、已经有 blocks 的章。id 保持不动。
EXISTING = {
    "第二章抗原": "ch01",
    "第三章免疫器官与组织": "ch03",
    "第四章免疫分子": "ch04",
    "第五章免疫细胞": "ch05",
    "第六章免疫应答": "ch06",
    "第七章免疫病理": "ch07",
}


def pdf_pages(pdf: Path) -> int:
    out = subprocess.check_output(["pdfinfo", str(pdf)], text=True)
    for line in out.splitlines():
        if line.startswith("Pages:"):
            return int(line.split()[1])
    sys.exit("pdfinfo 没有 Pages")


def main() -> None:
    chapter_doc = json.loads(CHAPTER.read_text())
    books_doc = json.loads(BOOKS.read_text())
    toc = json.loads(TOC.read_text())
    if toc.get("status") != "ready" or toc.get("bookId") != BOOK_ID:
        sys.exit("目录不是成功的 immunology-3rd")
    offset = chapter_doc["chapters"][0]["pageOffset"]
    if any(ch["pageOffset"] != offset for ch in chapter_doc["chapters"]):
        sys.exit("现有章的 pageOffset 不一致，不写")
    pdf = ROOT / chapter_doc["pdf"]
    last_physical = pdf_pages(pdf)

    numbered = [e for e in toc["entries"] if isinstance(e.get("printed"), int)]
    if len(numbered) < 2:
        sys.exit("有印刷页码的目录条目不足")

    by_id = {ch["id"]: ch for ch in chapter_doc["chapters"]}
    written = []
    next_new = 8
    for index, entry in enumerate(numbered):
        title = entry["title"]
        printed = entry["printed"]
        start = printed + offset
        if index + 1 < len(numbered):
            end = numbered[index + 1]["printed"] + offset - 1
        else:
            end = last_physical
        if start < 1 or end < start or start > last_physical:
            sys.exit(f"{title} 的物理页 {start}–{end} 不在 1–{last_physical}")
        if end > last_physical:
            end = last_physical
        chapter_id = EXISTING.get(title)
        if chapter_id is None:
            chapter_id = f"ch{next_new:02d}"
            next_new += 1
        else:
            old = by_id.get(chapter_id)
            if old and chapter_id != "ch01" and (
                old["physicalStart"] != start or old["physicalEnd"] != end
            ):
                sys.exit(
                    f"{chapter_id} 现有页码 {old['physicalStart']}–{old['physicalEnd']}"
                    f" 和目录 {start}–{end} 不一致"
                )
        title_out = title
        if chapter_id in by_id and chapter_id != "ch01":
            title_out = by_id[chapter_id]["title"]
        written.append(
            {
                "id": chapter_id,
                "title": title_out,
                "physicalStart": start,
                "physicalEnd": end,
                "pageOffset": offset,
            }
        )

    ids = [ch["id"] for ch in written]
    if len(ids) != len(set(ids)):
        sys.exit(f"章 id 重复：{ids}")
    chapter_doc["chapters"] = written
    CHAPTER.write_text(json.dumps(chapter_doc, ensure_ascii=False, indent=2) + "\n")

    found = False
    for book in books_doc["books"]:
        if book["id"] != BOOK_ID:
            continue
        book["chapterIds"] = ids
        found = True
    if not found:
        sys.exit("books.json 里没有这本书")
    BOOKS.write_text(json.dumps(books_doc, ensure_ascii=False, indent=2) + "\n")
    print(f"wrote {len(written)} chapters, last physical page {last_physical}")
    for ch in written:
        print(f"  {ch['id']} {ch['physicalStart']}-{ch['physicalEnd']} {ch['title']}")


if __name__ == "__main__":
    main()
