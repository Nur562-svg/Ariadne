import { deskPageHref } from "@/lib/ocr-page";

/** 印刷页 → 已解析配置章 id。键是印刷页。服务端装配后可传给客户端。 */
export type ChapterByPage = Record<number, string>;

export function lessonReadingHref(bookId: string, chapterId: string, page: number): string {
  return `/lesson?book=${encodeURIComponent(bookId)}&chapter=${encodeURIComponent(chapterId)}&page=${page}`;
}

export function readingHrefForPrintedPage(
  bookId: string | null | undefined,
  page: number | null | undefined,
  chapterByPage: ChapterByPage | undefined,
): string | null {
  if (bookId == null || bookId === "" || page == null || chapterByPage == null) return null;
  const chapterId = chapterByPage[page];
  if (typeof chapterId !== "string" || chapterId.length === 0) return null;
  return lessonReadingHref(bookId, chapterId, page);
}

/**
 * 能对上已解析章的印刷页 → 课文该页。
 * 对不上、但 OCR 表允许时，仍回旧的 /desk?book=&page=。
 * 鬼页 → null，调用方保持纯文。
 */
export function pageOpenHref(
  bookId: string | null | undefined,
  page: number | null | undefined,
  chapterByPage: ChapterByPage | undefined,
  validPages?: number[],
): string | null {
  const lesson = readingHrefForPrintedPage(bookId, page, chapterByPage);
  if (lesson) return lesson;
  return deskPageHref(bookId, page, validPages);
}
