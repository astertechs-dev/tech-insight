import { ExternalLink } from "lucide-react";
import { useId, useRef, useState } from "react";
import { positionAfter } from "@/lib/lines";
import { Choice } from "../choice";
import { SEGMENTS_CLASSES } from "../segments";
import { Mistake, Required } from "./field";
import { lineAt } from "./follow";
import { Preview } from "./preview";
import { Toolbar } from "./toolbar";

const GUIDE_URL =
  "https://docs.github.com/ja/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax";

/** 左右に並べる幅がないときに、どちらを見せるか */
export type Side = "source" | "result";

const SIDES = [
  ["source", "書く"],
  ["result", "見え方"],
] as const;

type BodyFieldProps = {
  value: string;
  onChange: (value: string) => void;
  error: string | undefined;
  side: Side;
  onTurn: (side: Side) => void;
};

/** 本文を Markdown で書く欄。読む人からの見え方を、横に並べる。幅がなければ、切り替えて見る。 */
export function BodyField({ value, onChange, error, side, onTurn }: BodyFieldProps) {
  const id = useId();
  const source = useRef<HTMLTextAreaElement>(null);
  /** 書いているところの行。書き始めるまでは、先頭 */
  const [line, setLine] = useState(1);
  /** 最後にカーソルがあったところと、そのときの本文 */
  const caret = useRef<{ text: string; position: number }>(undefined);
  const locate = ({ value, selectionEnd }: HTMLTextAreaElement) => {
    caret.current = { text: value, position: selectionEnd };
    setLine(lineAt(value, selectionEnd));
  };

  /** 離れている間に、ほかの人の変更と合わせて本文が変わると、カーソルは終わりへ動く。書いていたところに戻す。 */
  function restore(field: HTMLTextAreaElement) {
    if (!caret.current || caret.current.text === field.value) return;
    const { text, position } = caret.current;
    const moved = positionAfter(text, field.value, position);
    field.setSelectionRange(moved, moved);
  }

  return (
    <div className="@container rounded-card border border-line-field">
      <div className="grid grid-cols-1 rounded-t-card border-b border-line bg-panel @3xl:grid-cols-2">
        <div className="flex min-h-12 flex-wrap items-center gap-x-4 py-1 pr-2 pl-4">
          <div className="mr-auto flex flex-wrap items-center gap-x-3">
            <div className="text-ui">
              <label htmlFor={id} className="font-bold">
                本文
              </label>
              <Required />
            </div>
            {/* 欄の下に出すと、欄が高いので、画面の外になる */}
            {error && <Mistake id={`${id}-error`}>{error}</Mistake>}
          </div>
          <fieldset className={`@3xl:hidden ${SEGMENTS_CLASSES}`}>
            <legend className="sr-only">本文の表示</legend>
            {SIDES.map(([value, name]) => (
              <Choice
                key={value}
                name="side"
                checked={value === side}
                onChange={() => onTurn(value)}
              >
                {name}
              </Choice>
            ))}
          </fieldset>
          <Toolbar
            source={source}
            className={`flex-wrap @max-3xl:-ml-2 @3xl:flex @max-3xl:pointer-coarse:-ml-3 ${side === "source" ? "flex" : "hidden"}`}
          />
        </div>
        <p
          aria-hidden
          className="hidden items-center border-l border-line px-5 text-ui font-bold @3xl:flex"
        >
          読む人からの見え方
        </p>
      </div>
      <div className="grid grid-cols-1 @3xl:grid-cols-2">
        <textarea
          ref={source}
          id={id}
          name="content"
          required
          aria-invalid={Boolean(error)}
          aria-describedby={error && `${id}-error`}
          value={value}
          onChange={({ currentTarget }) => {
            onChange(currentTarget.value);
            locate(currentTarget); // キーもマウスも使わずに書き換わると、onSelect は呼ばれない
          }}
          onSelect={({ currentTarget }) => locate(currentTarget)}
          onFocus={({ currentTarget }) => restore(currentTarget)}
          spellCheck={false}
          className={`h-writing min-h-40 w-full resize-y p-4 font-mono text-field focus:inset-ring-2 focus:inset-ring-focus focus:outline-hidden aria-[invalid=true]:not-focus:inset-ring aria-[invalid=true]:not-focus:inset-ring-danger @3xl:block ${side === "source" ? "block" : "hidden"}`}
        />
        {/* 高さは、左の欄に合わせる */}
        <div
          className={`relative h-writing border-line @3xl:block @3xl:h-auto @3xl:border-l ${side === "result" ? "block" : "hidden"}`}
        >
          <Preview text={value} line={line} shown={side === "result"} />
        </div>
      </div>
      <div className="flex flex-wrap justify-between gap-x-4 rounded-b-card border-t border-line px-4 py-2 text-data text-ink-faint">
        <a
          href={GUIDE_URL}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-6 items-center gap-1.5 underline underline-offset-3 hover:text-ink pointer-coarse:min-h-control"
        >
          Markdown の書き方
          <ExternalLink size={13} role="img" aria-label="（新しいタブで開く）" />
        </a>
        <span className="self-center">{[...value].length.toLocaleString("ja-JP")} 字</span>
      </div>
    </div>
  );
}
