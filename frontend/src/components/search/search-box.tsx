"use client";

import { Search, X } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { type Conditions, hrefWith, parseConditions, QUESTION_MAX_LENGTH } from "@/lib/conditions";
import { useModifierKey } from "@/lib/modifier-key";
import { Button } from "../button";
import { SwitchLink, useSwitchTo } from "../switch-link";
import { ModeSwitch } from "./mode-switch";

const GUIDES = {
  semantic: {
    placeholder: "困っていることを、文章で書く",
    explanation: "言葉が違っても、内容の近い記事が見つかります。",
  },
  keyword: {
    placeholder: "記事に含まれる語を書く",
    explanation: "書いた語を、すべて含む記事が見つかります。",
  },
};

type SearchBoxProps = {
  conditions: Conditions;
  /** 探した記事が並んでいる間の、上に留まる小さな形 */
  compact: boolean;
  /** 質問したあとに呼ぶ */
  onAsk: () => void;
  /** この欄が見えるところまで、画面を戻す */
  onReturn: () => void;
};

/** 探したいことを書く欄。JavaScript が動く前でも、普通のフォームとして送れる。 */
export function SearchBox({ conditions, compact, onAsk, onReturn }: SearchBoxProps) {
  const switchTo = useSwitchTo();
  const modifier = useModifierKey();
  const form = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const { q = "", mode, category, author, year, article } = conditions;
  const { placeholder, explanation } = GUIDES[mode];
  /** 書ける長さに達したか。質問が変わったら、伝えるのをやめる */
  const [limit, setLimit] = useState({ q, reached: false });
  if (q !== limit.q) setLimit({ q, reached: false });

  // 「戻る」などで条件が変わったら、欄の中身も合わせる。JavaScript が動く前に書いたものは消さない
  const shown = useRef({ q, mode });
  useEffect(() => {
    if (q === shown.current.q && mode === shown.current.mode) return;
    shown.current = { q, mode };
    form.current?.reset();
  }, [q, mode]);

  /** 欄に書いてあるものと、選んである探し方を読む。 */
  function read() {
    // 送ったときに URL に入る名前と、同じ名前で読める
    const fields = Object.fromEntries(new FormData(form.current ?? undefined));
    const { q, mode } = parseConditions(fields as Record<string, string>);
    return { q, mode };
  }

  /** 欄を、これから開く条件に、先に合わせておく。画面が変わるまでの間に、続けて書いたものを消さない。 */
  function show({ q = "", mode }: Pick<Conditions, "q" | "mode">) {
    input.current!.value = q;
    shown.current = { q, mode };
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const asked = read();
    show(asked);
    switchTo(hrefWith(conditions, asked));
    if (asked.q) onAsk();
    else startOver();
  }

  /** 探し方を選ぶと、すぐに探し直す。続けて選び直せるように、現在地は動かさない。 */
  function searchAgain() {
    const asked = read();
    show(asked);
    if (asked.q || q) {
      switchTo(hrefWith(conditions, asked));
      onReturn();
    } else {
      // 質問がなければ、並ぶ記事は変わらない。見ているページも、そのままにする
      switchTo(hrefWith(conditions, { ...asked, page: conditions.page }));
    }
  }

  /** 続けて次の質問を書けるようにする。一覧に戻ると、この欄は上に留まらず、画面の外に出てしまう。 */
  function startOver() {
    input.current?.focus({ preventScroll: true });
    onReturn();
  }

  return (
    <form
      ref={form}
      role="search"
      action={article ? `/articles/${article}` : "/"}
      // 前に来たときの入力を、ブラウザーが書き戻さないようにする。URL の条件と合わなくなる
      autoComplete="off"
      onSubmit={submit}
      className={`relative flex flex-wrap items-center gap-2 rounded-card bg-popover pr-2.5 pl-4.5 shadow-box ${compact ? "py-1.5" : "py-2.5"}`}
    >
      <div className="flex min-w-0 grow-999 basis-72 items-center gap-2">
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
          aria-keyshortcuts="Control+K Meta+K"
          placeholder={placeholder}
          enterKeyHint="search"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          // 欄の高さは、行の高さで決める。行が低いと、g や y の下のほうが切れて見える
          className={`peer min-w-0 flex-1 appearance-none text-question text-ellipsis placeholder:text-ink-faint focus:outline-hidden [&::-webkit-search-cancel-button]:hidden ${compact ? "leading-10" : "leading-12"}`}
        />
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-card inset-ring inset-ring-line-strong peer-focus:inset-ring-2 peer-focus:inset-ring-focus"
        />
        {conditions.q && (
          <SwitchLink
            href={hrefWith(conditions, { q: undefined })}
            onClick={() => {
              show({ mode });
              startOver();
            }}
            aria-label="質問を消して、一覧に戻る"
            className="grid size-control flex-none place-items-center rounded-control text-ink-faint hover:bg-hover hover:text-ink"
          >
            <X size={18} aria-hidden />
          </SwitchLink>
        )}
        {modifier && !compact && (
          <kbd
            aria-hidden
            className="hidden flex-none rounded-control px-1.5 font-sans text-data text-ink-faint inset-ring inset-ring-line lg:pointer-fine:peer-placeholder-shown:block"
          >
            {modifier} + K
          </kbd>
        )}
      </div>
      <div className="flex grow flex-wrap items-center gap-2">
        <ModeSwitch mode={mode} onChoose={searchAgain} />
        <Button type="submit" look="primary">
          探す
        </Button>
      </div>
      {/* JavaScript が動く前に送っても、絞り込みを残す */}
      {Object.entries({ category, author, year }).map(
        ([name, value]) => value && <input key={name} type="hidden" name={name} value={value} />,
      )}
      <p aria-live="polite" className="basis-full text-data text-ink-faint empty:absolute">
        {limit.reached
          ? // 長い文を貼り付けると、ブラウザーは何も伝えずに、入りきらない分を捨てる
            `${QUESTION_MAX_LENGTH} 文字まで書けます。続きは入りません。`
          : !compact && explanation}
      </p>
    </form>
  );
}
