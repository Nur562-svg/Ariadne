import Link from "next/link";
import { cookies } from "next/headers";
import DeskSurfaceBridge from "@/components/desk/DeskSurfaceBridge";
import { CiteChip } from "@/components/CiteChip";
import LessonControls from "@/components/lesson/LessonControls";
import LessonNotebook from "@/components/lesson/LessonNotebook";
import LessonPracticeList from "@/components/lesson/LessonPracticeList";
import { SESSION_COOKIE, userForSession, type PublicUser } from "@/lib/account";
import {
  loadLesson,
  selectLessonPage,
  selectLessonPoint,
  type LessonPointSelection,
  type LessonReady,
} from "@/lib/lesson-chapter";
import { loadPointLecture, type LessonLecture } from "@/lib/lesson-lecture";
import { readNotebook } from "@/lib/lesson-notebook";
import { loadPointPractice } from "@/lib/lesson-practice";
import { listModelMenu, listStyles, type LessonStyleId, type ModelMenuItem, type StyleMenuItem } from "@/lib/model-catalog";

export const dynamic = "force-dynamic";

/**
 * 课文页。地址是 /lesson，不替换 /desk 的章页阅读。
 * 图只渲染这一章 blocks 里有的物理页；知识点用已经抽出的卡和原来的页码。
 * point 查询只打开本章的一个知识点，原图只跟这条引用走。
 */

function Column({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto w-full max-w-5xl px-8 py-10">{children}</div>;
}

function lessonHref(bookId: string, chapterId: string, printed: number) {
  const q = new URLSearchParams({
    book: bookId,
    chapter: chapterId,
    page: String(printed),
  });
  return `/lesson?${q.toString()}`;
}

function chapterHref(bookId: string, chapterId: string) {
  const q = new URLSearchParams({ book: bookId, chapter: chapterId });
  return `/lesson?${q.toString()}`;
}

function pointHref(bookId: string, chapterId: string, pointId: string, part?: "practice") {
  const q = new URLSearchParams({ book: bookId, chapter: chapterId, point: pointId });
  if (part === "practice") q.set("part", "practice");
  return `/lesson?${q.toString()}`;
}

/** 印刷页在本章 filePages 里才链到课文该页。对不上返回 null，芯片不链去别的页。 */
function lessonCiteHref(lesson: LessonReady, cite: { page?: number | null } | undefined): string | null | undefined {
  const page = cite?.page;
  if (typeof page !== "number") return undefined;
  if (!lesson.filePages.some((p) => p.printed === page)) return null;
  return lessonHref(lesson.bookId, lesson.chapterId, page);
}

function requestedPrinted(raw: string | undefined): number | null {
  if (raw == null || !/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export default async function LessonPage({
  searchParams,
}: {
  searchParams: Promise<{ book?: string; chapter?: string; page?: string; point?: string; part?: string }>;
}) {
  const sp = await searchParams;
  const user = userForSession((await cookies()).get(SESSION_COOKIE)?.value);
  const loaded = loadLesson(sp.book, sp.chapter);

  if (loaded.status === "need-choice") {
    return (
      <Column>
        <h1 className="brand-rule pb-2 text-3xl font-bold tracking-wide">课文</h1>
        <p className="mt-6 leading-8 text-foreground/90">从侧栏的在读书目里选一章。</p>
      </Column>
    );
  }
  if (loaded.status === "no-book") {
    return (
      <Column>
        <h1 className="brand-rule pb-2 text-3xl font-bold tracking-wide">课文</h1>
        <p className="mt-6 leading-8 text-foreground/90">没有这本书。</p>
        <Link
          href="/library"
          className="mt-6 inline-block text-sm text-cinnabar no-underline hover:underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-cinnabar"
        >
          回书架
        </Link>
      </Column>
    );
  }
  if (loaded.status === "no-chapter") {
    return (
      <Column>
        <h1 className="brand-rule pb-2 text-3xl font-bold tracking-wide">课文</h1>
        <p className="mt-6 leading-8 text-foreground/90">这本书的章配置里没有这一章。</p>
      </Column>
    );
  }
  if (loaded.status === "unparsed") {
    return (
      <Column>
        <h1 className="brand-rule pb-2 text-3xl font-bold tracking-wide">{loaded.title}</h1>
        <p className="mt-6 leading-8 text-foreground/90">这一章还没有解析。</p>
      </Column>
    );
  }

  return (
    <Column>
      <LessonBody
        lesson={loaded.lesson}
        requestedPage={requestedPrinted(sp.page)}
        pointId={sp.point}
        part={sp.part === "practice" ? "practice" : "course"}
        user={user}
        styles={listStyles()}
        models={listModelMenu()}
      />
    </Column>
  );
}

const linkClass =
  "text-cinnabar no-underline hover:underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-cinnabar";

function LessonPointScreen({
  lesson,
  selection,
  part,
  user,
  styles,
  models,
}: {
  lesson: LessonReady;
  selection: Exclude<LessonPointSelection, { status: "chapter" }>;
  part: "course" | "practice";
  user: PublicUser | null;
  styles: StyleMenuItem[];
  models: ModelMenuItem[];
}) {
  const back = (
    <Link href={chapterHref(lesson.bookId, lesson.chapterId)} className={`inline-block text-sm ${linkClass}`}>
      回到{lesson.title}
    </Link>
  );

  if (selection.status === "missing") {
    return (
      <>
        <DeskSurfaceBridge
          data={{
            book: { id: lesson.bookId, title: lesson.bookTitle },
            chapter: { id: lesson.chapterId, title: lesson.title },
            citePages: [],
          }}
        />
        <p className="text-sm text-muted">《{lesson.bookTitle}》</p>
        <div className="mt-2">{back}</div>
        <h1 className="brand-rule mt-4 pb-2 text-3xl font-bold tracking-wide">课文</h1>
        <p className="mt-6 leading-8 text-foreground/90">这一章没有这个知识点。</p>
      </>
    );
  }

  const { point, prev, next, page } = selection;
  const cited = point.cite?.page;
  const style: LessonStyleId =
    user && styles.some((item) => item.id === user.style) ? user.style : "default";
  const lecture = loadPointLecture(lesson.bookId, lesson.chapterId, point.id, style);
  const practice = loadPointPractice(lesson.bookId, lesson.chapterId, point.id, style);
  const notebook = user ? readNotebook(user.id, point.id) : null;
  const exportHref = `/api/lesson/export?${new URLSearchParams({
    book: lesson.bookId,
    chapter: lesson.chapterId,
    point: point.id,
    style,
  }).toString()}`;

  return (
    <div className="lg:flex lg:items-start lg:gap-10">
    <div className="min-w-0 flex-1">
      <DeskSurfaceBridge
        data={{
          book: { id: lesson.bookId, title: lesson.bookTitle },
          chapter: { id: lesson.chapterId, title: lesson.title },
          page: page?.printed ?? null,
          citePages: typeof cited === "number" ? [cited] : [],
          visibleEntityName: point.name,
          card: { id: point.id, name_zh: point.name },
        }}
      />
      <p className="text-sm text-muted">《{lesson.bookTitle}》</p>
      <div className="mt-2">{back}</div>
      <div className="mt-4 flex items-baseline justify-between gap-3">
        <h1 className="brand-rule min-w-0 pb-2 text-3xl font-bold tracking-wide">{point.name}</h1>
        <CiteChip cite={point.cite} pageHref={lessonCiteHref(lesson, point.cite)} />
      </div>
      {point.line ? <p className="mt-4 leading-8 text-foreground/90">{point.line}</p> : null}
      <LessonControls
        loggedIn={user !== null}
        styles={styles}
        models={models}
        styleId={style}
        modelId={user && models.some((item) => item.id === user.modelId) ? user.modelId : null}
      />
      <p className="mt-3 text-sm">
        <a href={exportHref} className={linkClass}>
          导出讲义
        </a>
      </p>
      <nav className="mt-6 flex gap-4 text-sm" aria-label="课程或练习">
        <Link
          href={pointHref(lesson.bookId, lesson.chapterId, point.id)}
          aria-current={part === "course" ? "page" : undefined}
          className={
            part === "course"
              ? "font-semibold text-cinnabar focus-visible:outline-2 focus-visible:outline-cinnabar"
              : "text-muted no-underline hover:text-cinnabar focus-visible:outline-2 focus-visible:outline-cinnabar"
          }
        >
          课程
        </Link>
        <Link
          href={pointHref(lesson.bookId, lesson.chapterId, point.id, "practice")}
          aria-current={part === "practice" ? "page" : undefined}
          className={
            part === "practice"
              ? "font-semibold text-cinnabar focus-visible:outline-2 focus-visible:outline-cinnabar"
              : "text-muted no-underline hover:text-cinnabar focus-visible:outline-2 focus-visible:outline-cinnabar"
          }
        >
          练习
        </Link>
      </nav>

      {part === "practice" ? (
        <>
          {practice.status === "failed" ? (
            <p className="mt-8 leading-8 text-foreground/90">{practice.reason}</p>
          ) : null}
          {practice.status === "ready" ? (
            <LessonPracticeList
              atoms={practice.items.map((item) => ({
                id: item.id,
                prompt: item.prompt,
                answer: item.answer,
                quote: item.quote,
                cite: { page: item.printed, quote: item.quote, verified: false },
                pageHref: lessonCiteHref(lesson, { page: item.printed }),
              }))}
            />
          ) : (
            <LessonPracticeList
              atoms={point.atoms.map((atom) => ({
                id: atom.id,
                prompt: atom.prompt,
                answer: atom.answer,
                cite: atom.cite,
                pageHref: lessonCiteHref(lesson, atom.cite),
              }))}
            />
          )}
        </>
      ) : (
        <>
      <LectureBlock
        lecture={lecture}
        style={style}
        pageHrefFor={(printed) => lessonCiteHref(lesson, { page: printed })}
      />
      {point.fields.length > 0 ? (
        <div className="mt-8">
          {point.fields.map((field, index) => (
            <div key={`${field.label}-${index}`} className="border-t border-line py-4">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-sm font-semibold text-foreground">{field.label}</h2>
                <CiteChip cite={field.cite} pageHref={lessonCiteHref(lesson, field.cite)} />
              </div>
              <p className="mt-1 leading-8 text-foreground/90">{field.value}</p>
            </div>
          ))}
        </div>
      ) : null}

      {page && lesson.pdfRel ? (
        <figure className="mt-8">
          {/* eslint-disable-next-line @next/next/no-img-element -- pdftoppm 的原页 PNG 直接给浏览器，不经图像优化器改像素。 */}
          <img
            src={`/api/lesson/page?book=${encodeURIComponent(lesson.bookId)}&chapter=${encodeURIComponent(lesson.chapterId)}&physical=${page.physical}`}
            alt={`《${lesson.bookTitle}》${point.name} 印刷页 p.${page.printed}`}
            className="h-auto w-full border border-line bg-card"
          />
          <figcaption className="mt-2 text-sm leading-6 text-muted">
            印刷页 <span className="mono">p.{page.printed}</span>
            {" · "}
            PDF 物理页 <span className="mono">{page.physical}</span>
          </figcaption>
        </figure>
      ) : page ? (
        <p className="mt-8 leading-8 text-foreground/90">配置里的 PDF 不在磁盘上，这一页的原图渲染不了。</p>
      ) : (
        <p className="mt-8 text-sm leading-7 text-status-warn">
          {typeof cited === "number"
            ? `p.${cited} 不在这一章已解析的页里，所以没有原图。`
            : "这条知识点没有可用的印刷页，所以没有原图。"}
        </p>
      )}

      {point.confusions.length > 0 ? (
        <div className="mt-8">
          <h2 className="text-sm font-semibold tracking-wide text-muted">易错</h2>
          {point.confusions.map((item, index) => (
            <div key={`${item.vs}-${index}`} className="border-t border-line py-4">
              <p className="font-semibold leading-7 text-foreground">{item.vs}</p>
              <p className="mt-1 leading-8 text-foreground/90">{item.tip}</p>
            </div>
          ))}
        </div>
      ) : null}
        </>
      )}

      {prev || next ? (
        <nav className="mt-8 flex gap-4 text-sm" aria-label="这一章的知识点">
          {prev ? (
            <Link
              href={pointHref(lesson.bookId, lesson.chapterId, prev.id, part === "practice" ? "practice" : undefined)}
              className={linkClass}
            >
              上一个
            </Link>
          ) : null}
          {next ? (
            <Link
              href={pointHref(lesson.bookId, lesson.chapterId, next.id, part === "practice" ? "practice" : undefined)}
              className={linkClass}
            >
              下一个
            </Link>
          ) : null}
        </nav>
      ) : null}

      <p className="mt-10 text-sm leading-7 text-muted">
        以上内容来自这一章的教材原页和已抽出的知识点。页码未核验的保持琥珀。请仔细甄别。
      </p>
      <p className="mt-2 text-sm leading-7 text-muted">追问写在右侧 Clew。</p>
    </div>
    <LessonNotebook
      loggedIn={user !== null}
      bookId={lesson.bookId}
      chapterId={lesson.chapterId}
      pointId={point.id}
      style={style}
      sentences={lecture.status === "ready" ? lecture.sentences.map((sentence) => ({ id: sentence.id, text: sentence.text })) : []}
      savedIds={notebook?.sentenceIds ?? []}
    />
    </div>
  );
}

function LectureBlock({
  lecture,
  style,
  pageHrefFor,
}: {
  lecture: LessonLecture;
  style: LessonStyleId;
  pageHrefFor: (printed: number) => string | null | undefined;
}) {
  if (lecture.status === "missing") {
    if (style === "default") return null;
    return <p className="mt-8 leading-8 text-foreground/90">这一档语言还没有写出来。</p>;
  }
  if (lecture.status === "failed") {
    return <p className="mt-8 leading-8 text-foreground/90">这一页没有写出讲义。</p>;
  }
  const cite = (sentence: { printed: number; quote: string }) => (
    <div className="mt-2">
      <CiteChip
        cite={{ page: sentence.printed, quote: sentence.quote, verified: false }}
        pageHref={pageHrefFor(sentence.printed)}
      />
    </div>
  );
  return (
    <div className="mt-8 space-y-4">
      {lecture.clinical.length === 0 ? (
        <p className="leading-8 text-foreground/90">这一页没有临床开头。</p>
      ) : (
        lecture.clinical.map((sentence) => (
          <div key={sentence.id}>
            <p className="leading-8 text-foreground/90">{sentence.text}</p>
            {cite(sentence)}
          </div>
        ))
      )}
      {lecture.sentences.map((sentence) => (
        <div key={sentence.id}>
          <p className="leading-8 text-foreground/90">{sentence.text}</p>
          {cite(sentence)}
        </div>
      ))}
      {lecture.comparisons.length === 0 ? (
        <p className="leading-8 text-foreground/90">这一页没有对照。</p>
      ) : (
        lecture.comparisons.map((sentence) => (
          <div key={sentence.id}>
            <p className="leading-8 text-foreground/90">{sentence.text}</p>
            {cite(sentence)}
          </div>
        ))
      )}
    </div>
  );
}

function LessonBody({
  lesson,
  requestedPage,
  pointId,
  part,
  user,
  styles,
  models,
}: {
  lesson: LessonReady;
  requestedPage: number | null;
  pointId?: string;
  part: "course" | "practice";
  user: PublicUser | null;
  styles: StyleMenuItem[];
  models: ModelMenuItem[];
}) {
  const point = selectLessonPoint(lesson.points, lesson.filePages, pointId);
  if (point.status !== "chapter") {
    return (
      <LessonPointScreen
        lesson={lesson}
        selection={point}
        part={part}
        user={user}
        styles={styles}
        models={models}
      />
    );
  }
  const selected = selectLessonPage(lesson.filePages, requestedPage);
  const citePages = [
    ...new Set(
      lesson.points
        .map((p) => p.cite?.page)
        .filter((n): n is number => typeof n === "number"),
    ),
  ].slice(0, 3);
  const idx = selected ? lesson.filePages.findIndex((p) => p.printed === selected.current.printed) : -1;
  const prev = idx > 0 ? lesson.filePages[idx - 1] : undefined;
  const next = idx >= 0 && idx < lesson.filePages.length - 1 ? lesson.filePages[idx + 1] : undefined;

  return (
    <>
      <DeskSurfaceBridge
        data={{
          book: { id: lesson.bookId, title: lesson.bookTitle },
          chapter: { id: lesson.chapterId, title: lesson.title },
          page: selected?.current.printed,
          citePages,
          visibleEntityName: lesson.points[0]?.name,
        }}
      />
      <p className="text-sm text-muted">《{lesson.bookTitle}》</p>
      <h1 className="brand-rule mt-2 pb-2 text-3xl font-bold tracking-wide">{lesson.title}</h1>

      {selected && lesson.pdfRel ? (
        <figure className="mt-8">
          {selected.rejected != null ? (
            <p className="mb-3 text-sm leading-7 text-status-warn">
              p.{selected.rejected} 不在这一章已解析的页里，所以没有换过去。
            </p>
          ) : null}
          {/* eslint-disable-next-line @next/next/no-img-element -- pdftoppm 的原页 PNG 直接给浏览器，不经图像优化器改像素。 */}
          <img
            src={`/api/lesson/page?book=${encodeURIComponent(lesson.bookId)}&chapter=${encodeURIComponent(lesson.chapterId)}&physical=${selected.current.physical}`}
            alt={`《${lesson.bookTitle}》${lesson.title} 印刷页 p.${selected.current.printed}`}
            className="h-auto w-full border border-line bg-card"
          />
          <figcaption className="mt-2 text-sm leading-6 text-muted">
            印刷页 <span className="mono">p.{selected.current.printed}</span>
            {" · "}
            PDF 物理页 <span className="mono">{selected.current.physical}</span>
          </figcaption>
          <nav className="mt-3 flex gap-4 text-sm" aria-label="这一章的页">
            {prev ? (
              <Link
                href={lessonHref(lesson.bookId, lesson.chapterId, prev.printed)}
                className={linkClass}
              >
                上一页
              </Link>
            ) : (
              <span className="text-muted">上一页</span>
            )}
            {next ? (
              <Link
                href={lessonHref(lesson.bookId, lesson.chapterId, next.printed)}
                className={linkClass}
              >
                下一页
              </Link>
            ) : (
              <span className="text-muted">下一页</span>
            )}
          </nav>
        </figure>
      ) : (
        <p className="mt-8 leading-8 text-foreground/90">
          {lesson.pdfRel
            ? "这一章的 blocks 里没有可用的印刷页记录，所以没有原图。"
            : "配置里的 PDF 不在磁盘上，这一页的原图渲染不了。"}
        </p>
      )}

      <details className="mt-8 border-t border-line pt-4">
        <summary className="cursor-pointer text-sm text-foreground hover:text-cinnabar focus-visible:outline-2 focus-visible:outline-cinnabar">
          这一章写下的事实
        </summary>
        <div className="mt-3 space-y-2 text-sm leading-7 text-foreground/85">
          {lesson.facts.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      </details>

      <h2 className="mt-10 text-sm font-semibold tracking-wide text-muted">知识点</h2>
      {lesson.points.length === 0 ? (
        <p className="mt-4 leading-8 text-foreground/90">这一章还没有抽出知识点。</p>
      ) : (
        <ul className="mt-2">
          {lesson.points.map((point) => (
            <li key={point.id} className="border-t border-line py-4">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="min-w-0 text-base font-semibold leading-7">
                  <Link
                    href={pointHref(lesson.bookId, lesson.chapterId, point.id)}
                    className="text-foreground no-underline hover:text-cinnabar hover:underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-cinnabar"
                  >
                    {point.name}
                  </Link>
                </h3>
                <CiteChip cite={point.cite} pageHref={lessonCiteHref(lesson, point.cite)} />
              </div>
              {point.line ? (
                <p className="mt-1 text-sm leading-7 text-foreground/90">{point.line}</p>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <p className="mt-10 text-sm leading-7 text-muted">
        以上内容来自这一章的教材原页和已抽出的知识点。页码未核验的保持琥珀。请仔细甄别。
      </p>
      <p className="mt-2 text-sm leading-7 text-muted">追问写在右侧 Clew。</p>
    </>
  );
}
