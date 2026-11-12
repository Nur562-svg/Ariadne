import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { NextResponse } from "next/server";
import { lessonPdfForPhysical } from "@/lib/lesson-chapter";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const execFileAsync = promisify(execFile);

/** 课文栏里的显示渲染。OCR 流水线自己的 dpi 不在这里改。 */
const DISPLAY_DPI = 120;

function plain(status: number, message: string) {
  return new NextResponse(message, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

function isPng(buf: Buffer): boolean {
  return buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
}

/**
 * 渲染某一章 blocks 里已经出现的一个物理页。
 * 查询：book、chapter、physical。物理页不在该章文件里 → 404，不拿别的章顶上。
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const bookId = url.searchParams.get("book") ?? "";
  const chapterId = url.searchParams.get("chapter") ?? "";
  const physicalRaw = url.searchParams.get("physical") ?? "";
  if (!/^\d+$/.test(physicalRaw)) return plain(404, "这一物理页不在该章已写出的 blocks 里。");
  const physical = Number(physicalRaw);
  const target = lessonPdfForPhysical(bookId, chapterId, physical);
  if (!target) return plain(404, "这一物理页不在该章已写出的 blocks 里。");

  let stamp = "nostat";
  try {
    const st = fs.statSync(target.absPath);
    stamp = `${Math.floor(st.mtimeMs)}-${st.size}`;
  } catch {
    return plain(404, "配置里的 PDF 不在磁盘上。");
  }

  const dir = path.join(os.tmpdir(), "ariadne-lesson-pages");
  const png = path.join(dir, `${chapterId}-p${physical}-d${DISPLAY_DPI}-${stamp}.png`);
  try {
    if (!fs.existsSync(png)) {
      fs.mkdirSync(dir, { recursive: true });
      const tmp = path.join(dir, `.tmp-${process.pid}-${Date.now()}-${physical}`);
      await execFileAsync(
        "pdftoppm",
        [
          "-f",
          String(physical),
          "-l",
          String(physical),
          "-r",
          String(DISPLAY_DPI),
          "-png",
          "-singlefile",
          target.absPath,
          tmp,
        ],
        { timeout: 60_000 },
      );
      const produced = `${tmp}.png`;
      if (!fs.existsSync(produced)) return plain(500, "这一页没有渲染出来。");
      fs.renameSync(produced, png);
    }
    const buf = fs.readFileSync(png);
    if (!isPng(buf)) return plain(500, "这一页没有渲染出来。");
    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "private, max-age=86400",
      },
    });
  } catch (err) {
    console.error("[lesson-page] pdftoppm failed", err);
    return plain(500, "这一页没有渲染出来。");
  }
}
