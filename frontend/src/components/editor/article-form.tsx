import { useEffect, useRef, useState } from "react";
import type { Reason } from "@/lib/api/error";
import { type Draft, EMPTY_DRAFT } from "@/lib/draft";
import { Button } from "../button";
import { Failure } from "../failure";
import { AuthorField } from "./author-field";
import { BodyField, type Side } from "./body-field";
import { CategoryField } from "./category-field";
import { DateField } from "./date-field";
import { TitleField } from "./title-field";

/** 送ったものと、断られた理由 */
export type Refusal = { sent: Draft; reason: Reason };

type ArticleFormProps = {
  /** 残しておいた書きかけを読み終えるまでは `undefined`。それまでは書けない */
  draft: Draft | undefined;
  onChange: (changes: Partial<Draft>) => void;
  refusal: Refusal | undefined;
  /** 送っている間は、書き換えられない */
  sending: boolean;
  onSubmit: () => void;
};

/** 記事の項目を書く欄。間違いは、API が返した理由を、その項目のすぐ下に出す。 */
export function ArticleForm({ draft, onChange, refusal, sending, onSubmit }: ArticleFormProps) {
  const form = useRef<HTMLFormElement>(null);
  const [side, setSide] = useState<Side>("source");
  const locked = !draft || sending;
  const { title, content, author, category, published_at } = draft ?? EMPTY_DRAFT;

  /** 直してほしいこと。その項目を書き換えたら、出すのをやめる */
  function mistakeIn(field: keyof Draft): string | undefined {
    if (!refusal || draft?.[field] !== refusal.sent[field]) return undefined;
    return refusal.reason.errors.find((error) => error.field === field)?.message;
  }
  const general = refusal?.reason.errors.every(({ field }) => !(field in EMPTY_DRAFT));

  // 本文に間違いがあれば、直せるように、書く側を見せる
  const [answered, setAnswered] = useState(refusal);
  if (refusal !== answered) {
    setAnswered(refusal);
    if (mistakeIn("content")) setSide("source");
  }

  // 開いたら、すぐに題名から書けるようにする。もうほかのものを操作していたら、そのままにする
  const ready = draft !== undefined;
  useEffect(() => {
    if (ready && document.activeElement === document.body) {
      form.current?.querySelector("textarea")?.focus({ preventScroll: true });
    }
  }, [ready]);

  // 断られたら、また書けるようになったところで、最初の間違いへ移る
  useEffect(() => {
    if (sending || !refusal) return;
    form.current
      ?.querySelector<HTMLElement>(
        ':is(input, textarea)[aria-invalid="true"], fieldset[aria-invalid="true"] input',
      )
      ?.focus();
  }, [sending, refusal]);

  return (
    <form
      ref={form}
      noValidate // 決まりは API だけに置く
      autoComplete="off"
      onSubmit={(event) => {
        event.preventDefault();
        if (!locked) onSubmit();
      }}
      className="@container mt-6"
    >
      {/* 欄で Enter キーを押しても公開しないように、押せない送信ボタンを、いちばん前に置く */}
      <button type="submit" disabled hidden />
      <div className="@editor:flex @editor:items-start @editor:gap-8">
        {/* fieldset は、まとめて書けなくするためだけに使う。読み上げでは、組として伝えない（role="none"） */}
        <fieldset role="none" disabled={locked} className="grid min-w-0 grow grid-cols-1 gap-6">
          <TitleField
            value={title}
            onChange={(title) => onChange({ title })}
            error={mistakeIn("title")}
          />
          <BodyField
            value={content}
            onChange={(content) => onChange({ content })}
            error={mistakeIn("content")}
            side={side}
            onTurn={setSide}
          />
        </fieldset>
        <div className="mt-6 grid grid-cols-1 gap-6 @editor:mt-0 @editor:w-58 @editor:flex-none">
          <fieldset
            role="none"
            disabled={locked}
            className="grid min-w-0 grid-cols-1 items-start gap-6 @3xl:grid-cols-3 @editor:grid-cols-1"
          >
            <AuthorField
              value={author}
              onChange={(author) => onChange({ author })}
              error={mistakeIn("author")}
            />
            <CategoryField
              value={category}
              onChange={(category) => onChange({ category })}
              error={mistakeIn("category")}
            />
            <DateField
              value={published_at}
              onChange={(published_at) => onChange({ published_at })}
              error={mistakeIn("published_at")}
            />
          </fieldset>
          {general && <Failure reason={refusal!.reason} />}
          {/* disabled にすると、キーボードで操作している人の現在地が消える */}
          <Button
            type="submit"
            look="primary"
            aria-disabled={locked}
            className="@3xl:min-w-50 @3xl:justify-self-end @editor:justify-self-stretch"
          >
            {sending ? "公開しています…" : "公開する"}
          </Button>
        </div>
      </div>
    </form>
  );
}
