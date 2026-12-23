"use client";

import { Search, X } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { type Conditions, hrefWith, QUESTION_MAX_LENGTH } from "@/lib/conditions";
import { Button } from "../button";
import { SwitchLink, useSwitchTo } from "../switch-link";

type SearchBoxProps = {
  conditions: Conditions;
  /** 記事が近い順に並んでいる間の、上に留まる小さな形 */
  compact: boolean;
  /** 質問したあとに呼ぶ */
  onAsk: () => void;
};

/** 質問を文章で書く欄。JavaScript が動く前でも、普通のフォームとして送れる。 */
export function SearchBox({ conditions, compact, onAsk }: SearchBoxProps) {
  const switchTo = useSwitchTo();
  const input = useRef<HTMLInputElement>(null);
  const { q = "", category, author, year } = conditions;
  /** 書ける長さに達したか。質問が変わったら、伝えるのをやめる */
  const [limit, setLimit] = useState({ q, reached: false });
  if (q !== limit.q) setLimit({ q, reached: false });

  // 「戻る」などで質問が変わったら、書いてあるものも合わせる。JavaScript が動く前に書いたものは消さない
  const asked = useRef(q);
  useEffect(() => {
    if (q === asked.current || !input.current) return;
    asked.current = q;
    input.current.value = q;
  }, [q]);

  function submit(event: FormEvent) {
    event.preventDefault();
    const q = input.current?.value.trim();
    switchTo(hrefWith(conditions, { q }));
    if (q) onAsk();
    else startOver();
  }

  /** 続けて次の質問を書けるようにする。一覧に戻ると、この欄は上に留まらず、画面の外に出てしまう。 */
  function startOver() {
    input.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  return (
    <form
      role="search"
      action="/"
      onSubmit={submit}
      className={`relative flex flex-wrap items-center gap-x-2 rounded-card bg-panel pr-2.5 pl-4.5 ${compact ? "py-1.5" : "py-2.5"}`}
    >
      <Search size={20} aria-hidden className="flex-none text-ink-faint" />
      <input
        ref={input}
        type="search"
        name="q"
        defaultValue={q}
        maxLength={QUESTION_MAX_LENGTH}
        onInput={({ currentTarget: { value } }) =>
          setLimit({ q, reached: value.length >= QUESTION_MAX_LENGTH })
        }
        aria-label="解決したいこと"
        placeholder="例: デプロイ中にサービスを止めたくない"
        enterKeyHint="search"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        // 欄の高さは、行の高さで決める。行が低いと、g や y の下のほうが切れて見える
        className={`peer min-w-0 flex-1 basis-20 appearance-none text-question text-ellipsis outline-none placeholder:text-ink-faint [&::-webkit-search-cancel-button]:hidden ${compact ? "leading-10" : "leading-12"}`}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-card inset-ring inset-ring-line-strong peer-focus:inset-ring-2 peer-focus:inset-ring-focus"
      />
      {/* JavaScript が動く前に送っても、絞り込みを残す */}
      {Object.entries({ category, author, year }).map(
        ([name, value]) => value && <input key={name} type="hidden" name={name} value={value} />,
      )}
      <div className="ml-auto flex items-center gap-2">
        {conditions.q && (
          <SwitchLink
            href={hrefWith(conditions, { q: undefined })}
            onClick={startOver}
            aria-label="質問を消して、一覧に戻る"
            className="grid size-control place-items-center rounded-control text-ink-faint hover:bg-hover hover:text-ink"
          >
            <X size={18} aria-hidden />
          </SwitchLink>
        )}
        <Button type="submit" look="primary">
          探す
        </Button>
      </div>
      {/* 長い文を貼り付けると、ブラウザーは何も伝えずに、入りきらない分を捨てる */}
      <p aria-live="polite" className="basis-full text-data text-ink-faint">
        {limit.reached && `${QUESTION_MAX_LENGTH} 文字まで書けます。続きは入りません。`}
      </p>
    </form>
  );
}
