import Link from "next/link";
import {
  cardsCitingPage,
  loadAllChapterPages,
  loadBookValidPages,
  loadBooks,
  loadCards,
  loadChapters,
  type PageCitingCard,
} from "@/lib/entities";
import { collectCiteQueue } from "@/lib/heye";
import DocumentPane from "@/components/desk/DocumentPane";
import DeskSurfaceBridge from "@/components/desk/DeskSurfaceBridge";
import LastOpenedTouch from "@/components/LastOpenedTouch";
import { chapterByPrintedPageForBooks, lessonNavForBook } from "@/lib/lesson-chapter";
import { loadToc } from "@/lib/toc";

export const dynamic = "force-dynamic";

/**
 * 书桌到达页是选书选章。没有 page 时不挂 DocumentPane。
 * ?page= 仍打开原来的章页阅读（旧深链）。无效 book id 回落第一本书并诚实提示。
 */

const linkClass =
  "text-foreground no-underline hover:text-cinnabar hover:underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-cinnabar";

function DeskChooser({
  book,
  books,
  invalidBook,
  badBookId,
}: {
  book: { id: string; title: string };
  books: { id: string; title: string }[];
  invalidBook: boolean;
  badBookId?: string;
}) {
  const chapters = lessonNavForBook(book.id);
  const toc = loadToc(book.id);
  return (
    <div className="mx-auto w-full max-w-3xl px-8 py-10">
      {!invalidBook ? (
        <LastOpenedTouch bookId={book.id} deskHref={`/desk?book=${encodeURIComponent(book.id)}`} />
      ) : null}
      <DeskSurfaceBridge
        data={{
          book: { id: book.id, title: book.title },
          citePages: [],
        }}
      />
      {invalidBook ? (
        <p className="mb-6 text-sm leading-7 text-status-warn">
          书库中没有 book id「{badBookId}」——已回落到第一本书。可从书架打开正确书目。
        </p>
      ) : null}
      <h1 className="brand-rule pb-2 text-3xl font-bold tracking-wide">{book.title}</h1>
      <p className="mt-4 leading-8 text-foreground/90">选择一章。</p>
      <p className="mt-3 text-sm">
        <Link href={`/atlas?book=${encodeURIComponent(book.id)}`} className={linkClass}>
          查看图鉴
        </Link>
      </p>
      <details className="mt-8 border-t border-line pt-4">
        <summary className="cursor-pointer text-sm text-foreground hover:text-cinnabar focus-visible:outline-2 focus-visible:outline-cinnabar">
          目录识别
        </summary>
        {toc.status === "missing" ? (
          <p className="mt-3 text-sm leading-7 text-foreground/85">还没有识别目录。</p>
        ) : toc.status === "failed" ? (
          <p className="mt-3 text-sm leading-7 text-foreground/85">目录没有识别出来。</p>
        ) : (
          <p className="mt-3 text-sm leading-7 text-foreground/85">
            来自物理页 {toc.physicalStart}–{toc.physicalEnd} 的 OCR。共 {toc.entries.length} 条。
          </p>
        )}
      </details>
      {books.length > 1 ? (
        <ul className="mt-6 flex flex-col gap-1" aria-label="书">
          {books.map((b) => (
            <li key={b.id}>
              {b.id === book.id ? (
                <span className="text-sm font-medium text-cinnabar">{b.title}</span>
              ) : (
                <Link href={`/desk?book=${encodeURIComponent(b.id)}`} className={`text-sm ${linkClass}`}>
                  {b.title}
                </Link>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      {chapters.length === 0 ? (
        <p className="mt-8 leading-8 text-foreground/90">这本书还没有章节。</p>
      ) : (
        <ul className="mt-8" aria-label="章节">
          {chapters.map((ch) => (
            <li key={ch.id} className="border-t border-line py-4">
              {ch.enterable ? (
                <Link
                  href={`/lesson?${new URLSearchParams({ book: book.id, chapter: ch.lessonChapterId ?? ch.id }).toString()}`}
                  className={`text-base font-semibold leading-7 ${linkClass}`}
                >
                  {ch.title}
                </Link>
              ) : (
                <p className="text-base font-semibold leading-7 text-muted">
                  {ch.title}
                  {ch.printed != null ? <span className="mono font-normal"> p.{ch.printed}</span> : null}
                  {ch.note ? <span className="mt-1 block text-sm font-normal">{ch.note}</span> : null}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default async function DeskPage({
  searchParams,
}: {
  searchParams: Promise<{ book?: string; page?: string; mode?: string }>;
}) {
  const { book: bookId, page: pageParam, mode: modeParam } = await searchParams;
  /** CiteChip / 核页深链：?page=N → DocumentPane 自动切章页并定位；?mode=split 可选。 */
  const initialPage = pageParam != null && /^\d+$/.test(pageParam) ? Number(pageParam) : null;
  const initialMode = modeParam === "split" || modeParam === "pages" ? modeParam : undefined;
  const books = loadBooks();
  const book = books.find((b) => b.id === bookId) ?? books[0];
  const invalidBook = bookId != null && !books.some((b) => b.id === bookId);

  if (!book) {
    return (
      <div className="mx-auto w-full max-w-2xl px-8 py-16">
        <h1 className="brand-rule pb-2 text-3xl font-bold">书桌</h1>
        <p className="mt-6 leading-8 text-foreground/90">
          书库还空着：先上传并解析教材、注册书目，书桌才有可读的讲义与实体卡。
        </p>
        <Link
          href="/ingest"
          className="mt-8 inline-block rounded-md bg-cinnabar px-5 py-2.5 text-white no-underline focus-visible:outline-2 focus-visible:outline-cinnabar focus-visible:outline-offset-2"
        >
          去导入教材 →
        </Link>
      </div>
    );
  }

  if (initialPage == null) {
    return (
      <DeskChooser book={book} books={books} invalidBook={invalidBook} badBookId={bookId} />
    );
  }

  const chapters = loadChapters().filter((c) => book.chapterIds.includes(c.id));
  const cards = loadCards({ bookId: book.id });
  const pages = loadAllChapterPages().filter(
    (p) => p.chapterId != null && book.chapterIds.includes(p.chapterId as string),
  );

  /** 页 → 引用该页的实体卡（轻量摘要；按卡名稳定排序）。 */
  const citingByPage: Record<number, PageCitingCard[]> = {};
  for (const p of pages) {
    if (p.page == null) continue;
    citingByPage[p.page] = cardsCitingPage(p.page, { bookId: book.id });
  }
  /** 页 → 本页待核 cite 数（collectCiteQueue 只读，零回写）。 */
  const bookQueue = collectCiteQueue({ bookId: book.id });
  const pendingByPage: Record<number, number> = {};
  for (const it of bookQueue) {
    pendingByPage[it.page] = (pendingByPage[it.page] ?? 0) + 1;
  }

  /**
   * T30 D 续开幽灵页消毒：仅当 ?page= 落在本书已解析页（p.page === initialPage）才写进
   * ariadne.desk.last-opened.v1 / recent-books.v1——page=999 不再进书架「续开 p.999」。
   * 同书无有效页时 touchLastOpened 保留原页（不误伤合法停留页）；DocumentPane 的
   * invalidPage 琥珀横幅与翻页 touchLastOpened（只跟合法 readingPage）不回退。
   */
  const validInitialPage =
    initialPage != null && pages.some((p) => p.page === initialPage) ? initialPage : undefined;

  return (
    <>
      {/* T21 续开指针写点：仅当命中已注册书（非法 bookId 已回落不写）；page 只写合法已解析页。 */}
      {!invalidBook ? (
        <LastOpenedTouch
          bookId={book.id}
          deskHref={`/desk?book=${encodeURIComponent(book.id)}`}
          page={validInitialPage}
        />
      ) : null}
      <DocumentPane
        key={`${book.id}:${initialPage ?? ""}`}
        book={book}
        books={books.map((b) => ({ id: b.id, title: b.title }))}
        chapters={chapters}
        cards={cards}
        pages={pages}
        invalidBook={invalidBook}
        badBookId={bookId}
        initialPage={initialPage}
        initialMode={initialMode}
        citingByPage={citingByPage}
        pendingByPage={pendingByPage}
        heyePool={bookQueue.map((it) => ({ key: it.key, cardId: it.cardId, page: it.page }))}
        bookValidPages={loadBookValidPages()}
        chapterByBook={chapterByPrintedPageForBooks(books.map((b) => b.id))}
      />
    </>
  );
}