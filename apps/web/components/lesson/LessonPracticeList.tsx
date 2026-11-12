"use client";

import { useState } from "react";
import { CiteChip } from "@/components/CiteChip";
import type { Cite } from "@/lib/entities";

export type PracticeAtom = {
  id: string;
  prompt: string;
  answer: string;
  cite?: Cite;
  pageHref?: string | null;
  quote?: string;
};

/** 揭晓只在这一页里展开卡上已有的答案，不写入学习进度。 */
export default function LessonPracticeList({ atoms }: { atoms: PracticeAtom[] }) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  if (atoms.length === 0) {
    return <p className="mt-8 leading-8 text-foreground/90">这一知识点还没有练习。</p>;
  }
  return (
    <ol className="mt-8">
      {atoms.map((atom, index) => {
        const shown = open[atom.id] === true;
        return (
          <li key={atom.id} className="border-t border-line py-4">
            <p className="text-sm text-muted">{index + 1}</p>
            <p className="mt-1 leading-8 text-foreground/90">{atom.prompt}</p>
            {shown ? (
              <div className="mt-3">
                <p className="leading-8 text-foreground/90">{atom.answer}</p>
                {atom.quote ? <p className="mt-2 text-sm leading-7 text-muted">{atom.quote}</p> : null}
                <div className="mt-2">
                  <CiteChip cite={atom.cite} pageHref={atom.pageHref} />
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setOpen((prev) => ({ ...prev, [atom.id]: true }))}
                className="mt-3 text-sm text-cinnabar focus-visible:outline-2 focus-visible:outline-cinnabar"
              >
                揭晓
              </button>
            )}
          </li>
        );
      })}
    </ol>
  );
}
