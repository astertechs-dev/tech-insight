import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { Reason } from "@/lib/api/error";
import { type Draft, EMPTY_DRAFT, FIELDS, type Refusal } from "@/lib/draft";
import { tooLong } from "@/lib/limits";
import { useModifierKey } from "@/lib/modifier-key";
import { Button } from "../button";
import { Failure } from "../failure";
import { AuthorField } from "./author-field";
import { BodyField, type Side } from "./body-field";
import { CategoryField } from "./category-field";
import { DateField } from "./date-field";
import { Mistakes } from "./mistakes";
import { TitleField } from "./title-field";

/**
 * 送るボタンの文字と、返事を待つ間の文字と、近道のキーでできること
 *
 * 保存を断られたことに気づかずに、続けてキーを押すことがある。ほかの人が消したものを公開し直したり、変えたものを
 * 上書きしたりしないように、その 2 つには、近道を用意しない。
 */
const ACTIONS = {
  publish: ["公開する", "公開しています…", "公開できます"],
  republish: ["新しい記事として公開する", "公開しています…", undefined],
  save: ["保存する", "保存しています…", "保存できます"],
  overwrite: ["上書きして保存する", "保存しています…", undefined],
} as const;

type ArticleFormProps = {
  /**
   * 新しい記事を公開するか、公開した記事への変更を保存するか。
   * `republish` は、消された記事への変更を、新しい記事として公開する。`overwrite` は、ほかの人の変更を上書きする
   */
  action: keyof typeof ACTIONS;
  draft: Draft;
  /** 書いたものを、画面に映せるようになったか。それまでに書くと消えるので、書けないようにする */
  ready: boolean;
  onChange: (changes: Partial<Draft>) => void;
  refusal: Refusal | undefined;
  /** 公開できたか分からないままなら、次にすること。断られた理由の代わりに見せる */
  unsure?: Pick<Reason, "title" | "detail">;
  /** 送っている間は、書き換えられない */
  sending: boolean;
  /** 送るボタンを控えめにするか。上に同じことをする目立つボタンがあるときと、送るものがないときに使う */
  secondary?: boolean;
  onSubmit: () => void;
};

/** 記事の項目を書く欄。間違いは、API が返した理由を、その項目のすぐ下に出す。長すぎるものは、送る前に伝える。 */
export function ArticleForm({
  action,
  draft,
  ready,
  onChange,
  refusal,
  unsure,
  sending,
  secondary,
  onSubmit,
}: ArticleFormProps) {
  const form = useRef<HTMLFormElement>(null);
  /** 送ろうとしたときに、現在地があったところ。送る間は欄に書けなくするので、欄にあった現在地は外れる */
  const place = useRef<HTMLElement>(null);
  const modifier = useModifierKey();
  const [name, waiting, shortcut] = ACTIONS[action];
  const [side, setSide] = useState<Side>("source");
  const locked = !ready || sending;

  /** 直してほしいこと。API が断った理由は、その項目を書き換えたら、出すのをやめる */
  function mistakeIn(field: keyof Draft): string | undefined {
    const problem = tooLong(field, draft[field]);
    if (problem || !refusal || draft[field] !== refusal.sent[field]) return problem;
    return refusal.reason.errors.find((error) => error.field === field)?.message;
  }

  /** 項目の欄へ移る。本文は、狭い画面では隠れていることがあるので、先に見せる。 */
  function visit(field: keyof Draft) {
    if (field === "content") flushSync(() => setSide("source"));
    form.current!.querySelector<HTMLElement>(`[name="${field}"]`)?.focus();
  }

  const general = refusal?.reason.errors.every(({ field }) => !(field in EMPTY_DRAFT));
  const failure = unsure ?? (general ? refusal!.reason : undefined);

  // 本文に間違いがあれば、直せるように、書く側を見せる
  const [answered, setAnswered] = useState(refusal);
  if (refusal !== answered) {
    setAnswered(refusal);
    if (mistakeIn("content")) setSide("source");
  }

  // 新しい記事なら、すぐに題名から書けるようにする。もうほかのものを操作していたら、そのままにする
  useEffect(() => {
    if (action === "publish" && ready && document.activeElement === document.body) {
      form.current?.querySelector("textarea")?.focus({ preventScroll: true });
    }
  }, [action, ready]);

  // 断られたら、また書けるようになったところで、最初の間違いへ移る。どの項目のことでもなければ、書いていたところに
  // 戻して、理由を見せる
  useEffect(() => {
    if (locked || !refusal) return;
    const mistake = form.current?.querySelector<HTMLElement>(
      ':is(input, textarea)[aria-invalid="true"], fieldset[aria-invalid="true"] input',
    );
    if (mistake) return mistake.focus();
    if (document.activeElement === document.body) place.current?.focus({ preventScroll: true });
    form.current?.querySelector('[role="alert"]')?.scrollIntoView({ block: "nearest" });
  }, [locked, refusal]);

  return (
    <form
      ref={form}
      noValidate // 間違いは、ブラウザーの吹き出しではなく、欄のそばで伝える
      autoComplete="off"
      onSubmit={(event) => {
        event.preventDefault();
        if (locked) return;
        place.current = document.activeElement as HTMLElement;
        onSubmit();
      }}
      className="@container mt-6"
    >
      {/* 欄で Enter キーを押しても公開しないように、押せない送信ボタンを、いちばん前に置く */}
      <button type="submit" disabled hidden />
      <div className="@editor:flex @editor:items-start @editor:gap-8">
        {/* fieldset は、まとめて書けなくするためだけに使う。読み上げでは、組として伝えない（role="none"） */}
        <fieldset role="none" disabled={locked} className="grid min-w-0 grow grid-cols-1 gap-6">
          <TitleField
            value={draft.title}
            onChange={(title) => onChange({ title })}
            error={mistakeIn("title")}
          />
          <BodyField
            value={draft.content}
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
              value={draft.author}
              onChange={(author) => onChange({ author })}
              error={mistakeIn("author")}
            />
            <CategoryField
              value={draft.category}
              onChange={(category) => onChange({ category })}
              error={mistakeIn("category")}
            />
            <DateField
              optional={action === "publish" || action === "republish"}
              value={draft.published_at}
              onChange={(published_at) => onChange({ published_at })}
              error={mistakeIn("published_at")}
            />
          </fieldset>
          {failure && <Failure reason={failure} />}
          <div className="grid gap-2 @3xl:min-w-50 @3xl:justify-self-end @editor:justify-self-stretch">
            <Mistakes fields={FIELDS.filter(mistakeIn)} onVisit={visit} />
            <Button
              type="submit"
              look={secondary ? "plain" : "primary"}
              aria-disabled={locked}
              aria-keyshortcuts={shortcut && "Control+Enter Meta+Enter"}
            >
              {sending ? waiting : name}
            </Button>
            {modifier && shortcut && (
              <p className="hidden text-center text-data text-ink-faint pointer-fine:block">
                {modifier} + Enter キーでも{shortcut}
              </p>
            )}
          </div>
        </div>
      </div>
    </form>
  );
}
