import { CircleAlert } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import type { TextPart } from "@/lib/api/schema";
import { languageOf } from "@/lib/article";
import type { Draft } from "@/lib/draft";
import { type Clash, contrast } from "@/lib/merge";
import { Button } from "../button";
import { Marked } from "../marked";

const NAMES: Record<keyof Draft, string> = {
  title: "タイトル",
  content: "本文",
  author: "著者",
  category: "カテゴリ",
  published_at: "公開日時",
};

/** 始めに並べる数と、続きを一度に並べる数。全体を書き直していると、段落の数だけぶつかることがある */
const FIRST = 20;
const MORE = 100;

const theirs = (clash: Clash) => clash.theirs;
const both = (clash: Clash) => [...clash.theirs, ...clash.mine];

type ClashesProps = {
  clashes: Clash[];
  /** 送っている間は、選べない */
  locked: boolean;
  onSettle: (settled: Clash[], choose: (clash: Clash) => string[]) => void;
};

/** ほかの人と同じところを直していたときに、両方の内容を見せて、どうするかを選んでもらう。 */
export function Clashes({ clashes, locked, onSettle }: ClashesProps) {
  const id = useId();
  const section = useRef<HTMLElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(FIRST);

  // 保存できなかったことに気づけるように、出たら、ここへ移る。画面より長くても、始めから見せる
  useLayoutEffect(() => {
    section.current?.focus({ preventScroll: true });
    head.current?.scrollIntoView({ block: "nearest" });
  }, []);

  // 選び終えたところは消えるので、次のところの見出しへ移る。続きを並べたら、その始めへ移る
  const next = useRef<number>(undefined);
  useLayoutEffect(() => {
    if (next.current === undefined) return;
    const headings = section.current!.querySelectorAll("h3");
    headings[Math.min(next.current, headings.length - 1)]?.focus();
    next.current = undefined;
  });

  return (
    <section
      ref={section}
      tabIndex={-1}
      aria-labelledby={id}
      className="mt-6 rounded-card border border-line-strong p-4.5 outline-none"
    >
      <div ref={head} className="flex scroll-my-6 flex-wrap items-center gap-x-3.5 gap-y-3">
        <span className="grid size-11 flex-none place-items-center rounded-full bg-control text-danger">
          <CircleAlert size={22} aria-hidden />
        </span>
        <div className="min-w-0 flex-1 basis-60">
          <h2 id={id} className="text-verdict">
            ほかの人が、同じところを先に直していました
          </h2>
          <p className="mt-1 text-ui text-ink-muted">
            まだ保存していません。このまま保存すると、下の {clashes.length.toLocaleString("ja-JP")}{" "}
            か所を、あなたの変更で上書きします。違うところの変更は、どちらも残します。
          </p>
        </div>
        {clashes.length > 1 && (
          <Button onClick={() => onSettle(clashes, theirs)} aria-disabled={locked}>
            すべて今の記事に合わせる
          </Button>
        )}
      </div>
      <ol>
        {clashes.slice(0, shown).map((clash, i) => (
          <Comparison
            key={`${clash.field}-${clash.line}`}
            clash={clash}
            locked={locked}
            onSettle={(choose) => {
              next.current = i;
              onSettle([clash], choose);
            }}
          />
        ))}
      </ol>
      {clashes.length > shown && (
        <div className="mt-4.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line pt-4">
          <p className="text-ui text-ink-muted">
            このほかに {(clashes.length - shown).toLocaleString("ja-JP")} か所
          </p>
          <Button
            onClick={() => {
              next.current = shown;
              setShown(shown + MORE);
            }}
          >
            続きを表示
          </Button>
        </div>
      )}
    </section>
  );
}

type ComparisonProps = {
  clash: Clash;
  locked: boolean;
  onSettle: (choose: (clash: Clash) => string[]) => void;
};

function Comparison({ clash, locked, onSettle }: ComparisonProps) {
  const id = useId();
  const inBody = clash.field === "content";
  const [mine, current] = contrast(
    textOf(clash.field, clash.mine),
    textOf(clash.field, clash.theirs),
  );
  return (
    <li className="@container mt-4.5 border-t border-line pt-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h3 id={id} tabIndex={-1} className="text-ui font-bold">
          {NAMES[clash.field]}
          {inBody && `の ${(clash.line + 1).toLocaleString("ja-JP")} 行目`}
        </h3>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => onSettle(theirs)} aria-disabled={locked} aria-describedby={id}>
            今の記事に合わせる
          </Button>
          {inBody && (
            <Button onClick={() => onSettle(both)} aria-disabled={locked} aria-describedby={id}>
              両方を残す
            </Button>
          )}
        </div>
      </div>
      <div className="mt-3 grid grid-cols-1 gap-3 @3xl:grid-cols-2">
        <Version name="今の記事" text={current} source={inBody} />
        <Version name="あなたの変更" text={mine} source={inBody} />
      </div>
    </li>
  );
}

function textOf(field: keyof Draft, lines: string[]): string {
  const text = lines.join("\n");
  // 前後の空の行は、見比べるのに要らない
  return field === "published_at" ? text.replace("T", " ") : text.replace(/^\n+|\n+$/g, "");
}

type VersionProps = {
  name: string;
  text: TextPart[];
  /** Markdown のまま見せるか */
  source: boolean;
};

function Version({ name, text, source }: VersionProps) {
  return (
    <div className="min-w-0">
      <h4 className="text-data text-ink-faint">{name}</h4>
      <div
        role="group"
        aria-label={name}
        tabIndex={0}
        lang={languageOf(text)}
        className={`mt-1 max-h-60 scrollbar-thin overflow-y-auto rounded-control bg-panel px-3 py-2 text-field wrap-anywhere whitespace-pre-wrap ${source ? "font-mono" : ""}`}
      >
        {text.length ? <Marked text={text} /> : <span className="text-ink-faint">（なし）</span>}
      </div>
    </div>
  );
}
