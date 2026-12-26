import { useId, useLayoutEffect, useRef, useState } from "react";
import type { TextPart } from "@/lib/api/schema";
import { languageOf } from "@/lib/article";
import { contrast } from "@/lib/contrast";
import type { Draft } from "@/lib/draft";
import type { Clash } from "@/lib/merge";
import { Button } from "../button";
import { Marked } from "../marked";
import { Stopped } from "./stopped";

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
  sending: boolean;
  onSettle: (settled: Clash[], choose: (clash: Clash) => string[]) => void;
  /** 選んでいないところを、書いたものに合わせて保存する */
  onSave: () => void;
};

/** ほかの人と同じところを直していたときに、両方の内容を見せて、どうするかを選んでもらう。 */
export function Clashes({ clashes, sending, onSettle, onSave }: ClashesProps) {
  const [shown, setShown] = useState(FIRST);
  const keys = keysOf(clashes);
  const list = useRef<HTMLOListElement>(null);

  // 選び終えたところは消えるので、次のところの見出しへ移る。続きを並べたら、その始めへ移る
  const next = useRef<number>(undefined);
  useLayoutEffect(() => {
    if (next.current === undefined) return;
    const headings = list.current!.querySelectorAll("h3");
    headings[Math.min(next.current, headings.length - 1)]?.focus();
    next.current = undefined;
  });

  return (
    <Stopped
      title={
        <>
          ほかの人が先に保存した内容と、
          <span className="wrap-anywhere break-keep">違うところがあります</span>
        </>
      }
      text={`まだ保存していません。このまま保存すると、下の ${clashes.length.toLocaleString("ja-JP")} か所を、あなたの変更で上書きします。ほかのところの変更は、どちらも残します。`}
      button={
        clashes.length > 1 && (
          <Button onClick={() => onSettle(clashes, theirs)} aria-disabled={sending}>
            すべて今の記事に合わせる
          </Button>
        )
      }
    >
      <ol ref={list}>
        {clashes.slice(0, shown).map((clash, i) => (
          <Comparison
            key={keys[i]}
            clash={clash}
            locked={sending}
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
      {/* 見比べ終えたところで、下まで探しに行かなくても、保存できるようにする */}
      <div className="mt-4.5 flex justify-end border-t border-line pt-4">
        <Button look="primary" onClick={onSave} aria-disabled={sending}>
          {sending ? "保存しています…" : "上書きして保存する"}
        </Button>
      </div>
    </Stopped>
  );
}

/**
 * それぞれを見分ける名前を答える。続きを書くと行がずれるので、今の記事の、どこに当たるかで見分ける。
 *
 * 今の記事で消えているところは、同じ場所にいくつも並ぶことがある。その中では、並ぶ順で見分ける。
 */
function keysOf(clashes: Clash[]): string[] {
  const counts = new Map<string, number>();
  return clashes.map(({ place: { field, theirs } }) => {
    const at = `${field}-${theirs.start}-${theirs.end}`;
    const count = counts.get(at) ?? 0;
    counts.set(at, count + 1);
    return `${at}-${count}`;
  });
}

type ComparisonProps = {
  clash: Clash;
  locked: boolean;
  onSettle: (choose: (clash: Clash) => string[]) => void;
};

function Comparison({ clash, locked, onSettle }: ComparisonProps) {
  const id = useId();
  const { field, mine: at } = clash.place;
  const inBody = field === "content";
  const [mine, current] = contrast(textOf(field, clash.mine), textOf(field, clash.theirs));
  return (
    <li className="@container mt-4.5 border-t border-line pt-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h3 id={id} tabIndex={-1} className="text-ui font-bold">
          {NAMES[field]}
          {inBody && `の ${(at.start + 1).toLocaleString("ja-JP")} 行目`}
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
