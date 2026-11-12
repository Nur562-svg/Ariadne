import { CiteChip } from "@/components/CiteChip";
import { lessonReadingHref } from "@/lib/lesson-href";
import { topicMaterial, presentTopicAnswer, TOPIC_BOOK_ID, TOPIC_CHAPTER_ID } from "@/lib/topic-answer";
import { currentUser } from "@/lib/current-user";
import { readTopic } from "@/lib/topics";

export const dynamic = "force-dynamic";

/**
 * 一条课题的短材料和已经落盘的回答。打开页面不调用模型。
 */

export default async function TopicPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await currentUser();
  const topic = user ? readTopic(id) : null;
  if (!user || topic === null || (topic !== "bad" && topic.userId !== user.id)) {
    return (
      <div className="mx-auto w-full max-w-3xl px-8 py-10">
        <h1 className="brand-rule pb-2 text-3xl font-bold tracking-wide">课题</h1>
        <p className="mt-6 leading-8 text-foreground/90">没有这个课题。</p>
      </div>
    );
  }
  if (topic === "bad") {
    return (
      <div className="mx-auto w-full max-w-3xl px-8 py-10">
        <h1 className="brand-rule pb-2 text-3xl font-bold tracking-wide">课题</h1>
        <p className="mt-6 leading-8 text-foreground/90">课题没有读出来。</p>
      </div>
    );
  }
  const material = topicMaterial(topic);
  const answer = presentTopicAnswer(topic.id);
  return (
    <div className="mx-auto w-full max-w-3xl px-8 py-10">
      <h1 className="brand-rule pb-2 text-3xl font-bold tracking-wide">{topic.title}</h1>
      <p className="mt-4 text-sm leading-7 text-muted">这次只用第五章的原文。</p>
      {material.ok ? (
        <p className="mt-6 whitespace-pre-wrap leading-8 text-foreground/90">{material.text}</p>
      ) : (
        <p className="mt-6 leading-8 text-foreground/90">{material.reason}</p>
      )}
      {answer.kind === "missing" ? <p className="mt-8 leading-8 text-foreground/90">还没有写出回答。</p> : null}
      {answer.kind === "reason" ? <p className="mt-8 leading-8 text-foreground/90">{answer.reason}</p> : null}
      {answer.kind === "sentences" ? (
        <div className="mt-8 space-y-4">
          {answer.sentences.map((sentence) => (
            <div key={`${sentence.printed}-${sentence.quote.slice(0, 24)}-${sentence.text.slice(0, 12)}`}>
              <p className="leading-8 text-foreground/90">{sentence.text}</p>
              <div className="mt-2">
                <CiteChip
                  cite={{ page: sentence.printed, quote: sentence.quote, verified: false }}
                  pageHref={lessonReadingHref(TOPIC_BOOK_ID, TOPIC_CHAPTER_ID, sentence.printed)}
                />
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
