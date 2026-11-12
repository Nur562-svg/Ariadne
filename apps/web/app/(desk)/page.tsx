import Link from "next/link";
import { cookies } from "next/headers";
import { SESSION_COOKIE, userForSession } from "@/lib/account";
import { loadAnnouncements } from "@/lib/announcements";
import { loadBooks } from "@/lib/entities";
import { listTopics } from "@/lib/topics";
import HomeAccount from "@/components/home/HomeAccount";

export const dynamic = "force-dynamic";

/**
 * 首页：左栏公告，右栏教材和课题。书架上的质量、草稿和带走进度在 /library。
 */

const linkClass =
  "text-foreground no-underline hover:text-cinnabar hover:underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-cinnabar";

export default async function HomePage() {
  const user = userForSession((await cookies()).get(SESSION_COOKIE)?.value);
  const books = loadBooks();
  const announcements = loadAnnouncements();
  const topics = user ? listTopics(user.id) : [];

  return (
    <div className="mx-auto w-full max-w-5xl px-8 py-10">
      <h1 className="brand-rule pb-2 text-4xl font-bold tracking-wide">首页</h1>
      <div className="mt-8 grid gap-10 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <section aria-label="公告">
          <h2 className="text-sm font-semibold tracking-wide text-muted">公告</h2>
          {announcements === null ? (
            <p className="mt-4 text-sm leading-7 text-foreground/85">公告没有读出来。</p>
          ) : announcements.length === 0 ? (
            <p className="mt-4 text-sm leading-7 text-foreground/85">还没有公告。</p>
          ) : (
            <ul className="mt-4">
              {announcements.map((item) => (
                <li key={item.title} className="border-t border-line py-3">
                  <p className="text-sm font-semibold text-foreground">{item.title}</p>
                  <p className="mt-1 text-sm leading-7 text-foreground/85">{item.body}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
        <div>
          <section aria-label="我的教材">
            <h2 className="text-sm font-semibold tracking-wide text-muted">我的教材</h2>
            {books.length === 0 ? (
              <>
                <p className="mt-4 leading-8 text-foreground/90">
                  书库还空着。先到 <span className="mono text-sm">/ingest</span> 上传教材 PDF、跑完 OCR 解析与实体卡抽取，
                  再在章清单里「注册进书库」，即可在书桌阅读、进入卡浏览器与学习环。
                  书目注册走应用内流程，不需要手工改 <span className="mono text-sm">config/books.json</span>。
                </p>
                <Link
                  href="/ingest"
                  className="mt-6 inline-block rounded-md bg-cinnabar px-5 py-2.5 text-white no-underline focus-visible:outline-2 focus-visible:outline-cinnabar focus-visible:outline-offset-2"
                >
                  去导入教材 →
                </Link>
              </>
            ) : (
              <ul className="mt-4">
                {books.map((book) => (
                  <li key={book.id} className="border-t border-line py-4">
                    <Link href={`/desk?book=${encodeURIComponent(book.id)}`} className={`text-base font-semibold ${linkClass}`}>
                      {book.title}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="mt-10" aria-label="我的课题">
            <h2 className="text-sm font-semibold tracking-wide text-muted">我的课题</h2>
            {user && topics === null ? <p className="mt-4 text-sm leading-7 text-foreground/85">课题没有读出来。</p> : null}
            {user && topics && topics.length === 0 ? (
              <p className="mt-4 text-sm leading-7 text-foreground/85">还没有课题。</p>
            ) : null}
            {user && topics && topics.length > 0 ? (
              <ul className="mt-4">
                {topics.map((topic) => (
                  <li key={topic.id} className="border-t border-line py-3">
                    <Link href={`/topic/${topic.id}`} className={`text-sm font-semibold ${linkClass}`}>
                      {topic.title}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
            <HomeAccount loggedIn={user !== null} />
          </section>
        </div>
      </div>
    </div>
  );
}
