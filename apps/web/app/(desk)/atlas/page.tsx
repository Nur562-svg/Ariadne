import Link from "next/link";
import { loadBooks, loadCards } from "@/lib/entities";
import { lessonNavForBook } from "@/lib/lesson-chapter";
import { loadToc } from "@/lib/toc";

export const dynamic = "force-dynamic";

/**
 * 知识图鉴。格子来自目录槽位，不手写章数。
 * 没有卡片的章不写成已经能学的知识点。
 */

const linkClass =
  "text-cinnabar no-underline hover:underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-cinnabar";

function statusOf(note: string | undefined, enterable: boolean, cards: number): string {
  if (note === "这一行没有印刷页码") return "这一行没有印刷页码";
  if (note === "章界已从目录写下，原文还没有解析。") return "章界已写但没有原文";
  if (enterable && cards === 0) return "原文已有但没有卡片";
  if (enterable) return "能进课文";
  return note ?? "这一章还没有解析";
}

export default async function AtlasPage({
  searchParams,
}: {
  searchParams: Promise<{ book?: string }>;
}) {
  const { book: bookId } = await searchParams;
  const books = loadBooks();
  const book = books.find((item) => item.id === bookId) ?? books[0];
  if (!book) {
    return (
      <div className="mx-auto w-full max-w-5xl px-8 py-10">
        <h1 className="brand-rule pb-2 text-3xl font-bold tracking-wide">知识图鉴</h1>
        <p className="mt-6 leading-8 text-foreground/90">书库还空着。</p>
      </div>
    );
  }
  const toc = loadToc(book.id);
  const chapters = lessonNavForBook(book.id);
  return (
    <div className="mx-auto w-full max-w-5xl px-8 py-10">
      <p className="text-sm text-muted">《{book.title}》</p>
      <h1 className="brand-rule mt-2 pb-2 text-3xl font-bold tracking-wide">知识图鉴</h1>
      {toc.status === "missing" ? <p className="mt-6 leading-8 text-foreground/90">还没有识别目录。</p> : null}
      {toc.status === "failed" ? <p className="mt-6 leading-8 text-foreground/90">目录没有识别出来。</p> : null}
      {toc.status === "ready" ? (
        <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {chapters.map((chapter, index) => {
            const chapterId = chapter.lessonChapterId ?? chapter.id;
            const cards = chapter.enterable ? loadCards({ bookId: book.id, chapterId }).length : 0;
            const status = statusOf(chapter.note, chapter.enterable, cards);
            const href =
              status === "能进课文"
                ? `/lesson?${new URLSearchParams({ book: book.id, chapter: chapterId }).toString()}`
                : null;
            return (
              <li key={chapter.id} className="border border-dashed border-line p-4">
                <p className="text-3xl font-semibold text-foreground">{String(index + 1).padStart(2, "0")}</p>
                <h2 className="mt-3 text-base font-semibold leading-7">{chapter.title}</h2>
                <p className="mt-2 text-sm leading-7 text-muted">{status}</p>
                {href ? (
                  <Link href={href} className={`mt-3 inline-block text-sm ${linkClass}`}>
                    进入课文
                  </Link>
                ) : null}
              </li>
            );
          })}
        </ol>
      ) : null}
    </div>
  );
}
