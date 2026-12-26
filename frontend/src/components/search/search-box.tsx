"use client";

import { ArrowUp } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { askHref, type Conditions, parseConditions, QUESTION_MAX_LENGTH } from "@/lib/conditions";
import { BUTTON_CLASSES, LOOK_CLASSES } from "../button";
import { useSwitchTo } from "../switch-link";
import { ModeSwitch } from "./mode-switch";

const PLACEHOLDERS = {
  semantic: "困っていることを、文章で書く",
  keyword: "記事に含まれる語を書く",
};

/** 書ける文字の残りがこれより多いうちは、残りを伝えない */
const PLENTY = 40;

export type SearchBoxProps = {
  conditions: Conditions;
  /** 一覧の下に留める、1 行の形にするか */
  compact?: boolean;
  /** キーワードで探して、見つからなかった文。語に直せるように、欄に入れておく */
  missed?: string;
  /** 質問したあとに呼ぶ */
  onAsk: () => void;
};

/** 探したいことを書く欄。JavaScript が動く前でも、普通のフォームとして送れる。 */
export function SearchBox({ conditions, compact, missed, onAsk }: SearchBoxProps) {
  const switchTo = useSwitchTo();
  const form = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [left, setLeft] = useState<number>();
  const { q, mode, category, author, year } = conditions;

  // 見つからなかった文を入れておき、直さないままほかの答えに移ったら、空に戻す
  useEffect(() => {
    const field = input.current!;
    // 次の質問を書き始めているか、書こうとしていたら、触らない
    if (!missed || field.value || field === document.activeElement) return;
    fill(field, missed);
    return () => {
      if (field.value.trim() === missed) fill(field, "");
    };
  }, [missed]);

  // 画面を離れた後の片付けでも呼ぶ。そのときは、もう `input` からは欄をたどれないので、受け取る
  function fill(field: HTMLInputElement, text: string) {
    field.value = text;
    setLeft(leftAfter(text));
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const field = input.current!;
    // 送ったときに URL に入る名前と、同じ名前で読める
    const fields = Object.fromEntries(new FormData(form.current!));
    const { q, mode } = parseConditions(fields as Record<string, string>);
    if (!q) return field.focus({ preventScroll: true });
    // 続けて、次の質問を書けるようにする。はじめの画面では、答えが届くまで、質問を見せておく。
    // 見つからなかった文を直さずに送ったときも、まだ直せるように残す
    if (!compact) setLeft(undefined);
    else if (q !== missed) fill(field, "");
    switchTo(askHref(conditions, { q, mode, page: 1 }));
    onAsk();
  }

  /** 質問がなければ、並ぶ記事は変わらない。書き方の案内と、質問の例だけを変える。 */
  function choose(mode: Conditions["mode"]) {
    switchTo(mode === "keyword" ? "/?mode=keyword" : "/");
  }

  const button = (
    <button
      type="submit"
      aria-label="探す"
      className={`${BUTTON_CLASSES} ${LOOK_CLASSES.primary} size-11 flex-none`}
    >
      <ArrowUp size={18} aria-hidden />
    </button>
  );
  return (
    <form
      ref={form}
      role="search"
      action="/"
      // 前に来たときの入力を、ブラウザーが書き戻さないようにする
      autoComplete="off"
      onSubmit={submit}
      className={`relative rounded-card bg-popover ${compact ? "flex flex-wrap items-center gap-x-2.5 py-1.25 pr-1.25 pl-4" : "grid grid-cols-1 gap-3 pt-3.5 pr-3.5 pb-3 pl-5 shadow-box"}`}
    >
      <input
        ref={input}
        type="search"
        name="q"
        maxLength={QUESTION_MAX_LENGTH}
        onInput={({ currentTarget }) => setLeft(leftAfter(currentTarget.value))}
        aria-label="解決したいこと"
        aria-keyshortcuts="Control+K Meta+K"
        placeholder={compact && q && mode === "semantic" ? "続けて尋ねる" : PLACEHOLDERS[mode]}
        enterKeyHint="search"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        // 欄の高さは、行の高さで決める。行が低いと、g や y の下のほうが切れて見える
        className={`peer min-w-0 flex-1 appearance-none bg-transparent leading-10 text-ellipsis placeholder:text-ink-faint focus:outline-hidden [&::-webkit-search-cancel-button]:hidden ${compact ? "text-ask-again" : "text-ask"}`}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-card inset-ring inset-ring-line-field peer-focus:inset-ring-2 peer-focus:inset-ring-focus"
      />
      {compact ? (
        <>
          <input type="hidden" name="mode" value={mode} />
          {button}
        </>
      ) : (
        <div className="-ml-1.5 flex items-center justify-between gap-3">
          <ModeSwitch mode={mode} onChoose={choose} />
          {button}
        </div>
      )}
      {/* JavaScript が動く前に送っても、絞り込みを残す */}
      {Object.entries({ category, author, year }).map(
        ([name, value]) => value && <input key={name} type="hidden" name={name} value={value} />,
      )}
      <p aria-live="polite" className="basis-full text-data text-ink-faint empty:absolute">
        {/* 長い文を貼り付けると、ブラウザーは何も伝えずに、入りきらない分を捨てる */}
        {left === 0 && `${QUESTION_MAX_LENGTH} 文字まで書けます。続きは入りません。`}
      </p>
      {left !== undefined && left > 0 && (
        <p className="basis-full text-data text-ink-faint">{`あと ${left} 文字書けます。`}</p>
      )}
    </form>
  );
}

/** 書ける文字の残り。十分にあるうちは、`undefined` にする。変換している間は、確定するまで、上限を超えて書ける。 */
function leftAfter(text: string): number | undefined {
  const left = Math.max(0, QUESTION_MAX_LENGTH - text.length);
  return left > PLENTY ? undefined : left;
}
