#!/usr/bin/env python3
"""识别种子 PDF 正文前的目录页。不改 config/chapter.json，不改已抽出的章和卡。

物理页范围是最早一章 physicalStart 之前。渲染和 OCR 用 parse_chapter 同一套
pdftoppm + ocrmac，dpi / 语言 / 页眉页脚阈值都读 config，不另设。

不足两条「以章或篇起头、行尾有印刷页码」的目录行时写成失败，entries 为空。
没有印刷页码的篇和章也收进来，printed 为 null，不编页码。节不收。
"""

from __future__ import annotations

import json
import re
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from parse_chapter import CONFIG, ROOT, classify, ocr_page, render_pages

SLOT_RE = re.compile(
    r"^第?[0-9０-９一二三四五六七八九十百零〇两]+[篇章]"
)
PAGE_RE = re.compile(r"(?<!\d)(\d{1,3})$")
LEADING_NOISE = re.compile(r"^[^0-9０-９一二三四五六七八九十百零〇两第]+")
FULLWIDTH_DIGITS = str.maketrans("０１２３４５６７８９", "0123456789")


def book_for_pdf(source: str) -> dict:
    books = json.loads((ROOT / "config" / "books.json").read_text())["books"]
    matched = [b for b in books if b.get("source") == source]
    if len(matched) != 1:
        sys.exit(f"config/books.json 里没有唯一 source={source} 的书")
    return matched[0]


def front_range(chapters: list[dict]) -> tuple[int, int]:
    starts = [c["physicalStart"] for c in chapters if isinstance(c.get("physicalStart"), int)]
    if not starts:
        sys.exit("chapter.json 里没有 physicalStart")
    first_chapter = min(starts)
    if first_chapter <= 1:
        sys.exit(f"最早一章从物理页 {first_chapter} 开始，前面没有目录页可认")
    return 1, first_chapter - 1


def line_text(raw: list, cfg: dict) -> list[str]:
    items: list[tuple[float, float, str]] = []
    for text, _conf, bbox in raw:
        text = str(text).strip()
        if not text:
            continue
        if classify(bbox, cfg) in ("header", "footer"):
            continue
        x, y, _w, h = bbox
        items.append((y + h / 2, x, text))
    items.sort(key=lambda item: (-item[0], item[1]))
    grouped: list[dict] = []
    for yc, x, text in items:
        if grouped and abs(grouped[-1]["yc"] - yc) <= 0.012:
            grouped[-1]["parts"].append((x, text))
        else:
            grouped.append({"yc": yc, "parts": [(x, text)]})
    lines = []
    for group in grouped:
        parts = sorted(group["parts"], key=lambda part: part[0])
        lines.append("".join(part[1] for part in parts))
    return lines


def compact_line(line: str) -> str:
    folded = line.translate(FULLWIDTH_DIGITS)
    compact = re.sub(r"[\s.．。·…⋯•・:：,，、\-—–]+", "", folded)
    return LEADING_NOISE.sub("", compact)


def parse_toc_line(line: str) -> tuple[str, int | None] | None:
    compact = compact_line(line)
    if not SLOT_RE.match(compact):
        return None
    page = PAGE_RE.search(compact)
    if page:
        printed = int(page.group(1))
        if printed < 1:
            return None
        title = compact[: page.start()]
    else:
        printed = None
        title = compact
    if not title or not re.search(r"[篇章]", title):
        return None
    return title, printed


def main() -> None:
    source = CONFIG["pdf"]
    pdf = ROOT / source
    if not pdf.is_file():
        sys.exit(f"PDF 不在磁盘上：{source}")
    book = book_for_pdf(source)
    chapters = CONFIG["chapters"]
    first, last = front_range(chapters)
    cfg = CONFIG["ocr"]
    if cfg.get("engine") != "apple-vision":
        sys.exit(f"未支持的 OCR 引擎：{cfg.get('engine')}")

    pages_out: list[dict] = []
    found: list[dict] = []
    seen: set[tuple[str, int | None]] = set()
    with tempfile.TemporaryDirectory(prefix="ariadne-toc-") as td:
        pngs = render_pages(pdf, first, last, cfg["dpi"], Path(td))
        if len(pngs) != last - first + 1:
            sys.exit(f"期望 {last - first + 1} 页，渲出 {len(pngs)} 页")
        for i, png in enumerate(pngs):
            physical = first + i
            raw = ocr_page(png, cfg["language"])
            lines = line_text(raw, cfg)
            pages_out.append({"physicalPage": physical, "lines": lines})
            for line in lines:
                parsed = parse_toc_line(line)
                if parsed is None:
                    continue
                title, printed = parsed
                key = (title, printed)
                if key in seen:
                    continue
                seen.add(key)
                found.append(
                    {
                        "title": title,
                        "printed": printed,
                        "physicalPage": physical,
                        "line": line,
                    }
                )
            print(f"  phys {physical}: {len(lines)} lines", file=sys.stderr)

    paged = [entry for entry in found if entry["printed"] is not None]
    ready = len(paged) >= 2
    entries = []
    if ready:
        for slot, entry in enumerate(found, start=1):
            entries.append({"slot": slot, **entry})
    doc = {
        "bookId": book["id"],
        "status": "ready" if ready else "failed",
        "pdf": source,
        "physicalStart": first,
        "physicalEnd": last,
        "ocr": {
            "engine": cfg["engine"],
            "dpi": cfg["dpi"],
            "language": cfg["language"],
        },
        "reason": None
        if ready
        else f"像样的目录行有 {len(paged)} 条，不足两条。",
        "entries": entries,
        "pages": pages_out,
    }
    out = ROOT / "data" / "toc" / f"{book['id']}.toc.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(doc, ensure_ascii=False, indent=2) + "\n")
    print(
        f"wrote {out} status={doc['status']} entries={len(entries)}",
        file=sys.stderr,
    )


if __name__ == "__main__":
    main()
