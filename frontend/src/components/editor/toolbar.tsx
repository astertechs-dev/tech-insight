import { Bold, Code, Heading, Link, List, TextQuote } from "lucide-react";
import { type KeyboardEvent, type RefObject, useState } from "react";
import { bold, code, type Edit, heading, link, list, quote, type Tool } from "./edits";

const TOOLS = [
  { name: "見出し", icon: Heading, tool: heading },
  { name: "太字", icon: Bold, tool: bold },
  { name: "コード", icon: Code, tool: code },
  { name: "箇条書き", icon: List, tool: list },
  { name: "引用", icon: TextQuote, tool: quote },
  { name: "リンク", icon: Link, tool: link },
];

/** 押すキーと、移る先のボタンの番号 */
const MOVES: Record<string, (index: number) => number> = {
  ArrowRight: (index) => (index + 1) % TOOLS.length,
  ArrowLeft: (index) => (index + TOOLS.length - 1) % TOOLS.length,
  Home: () => 0,
  End: () => TOOLS.length - 1,
};

type ToolbarProps = {
  source: RefObject<HTMLTextAreaElement | null>;
  className?: string;
};

/** Markdown の印を付けるボタン。Tab キーで止まるのは 1 か所だけにして、その中は矢印キーで選ぶ。 */
export function Toolbar({ source, className = "" }: ToolbarProps) {
  const [current, setCurrent] = useState(0);

  function use(tool: Tool) {
    const { current: field } = source;
    if (!field) return;
    apply(tool({ text: field.value, start: field.selectionStart, end: field.selectionEnd }), field);
  }

  function move(event: KeyboardEvent<HTMLDivElement>) {
    const next = MOVES[event.key]?.(current);
    if (next === undefined) return;
    event.preventDefault();
    event.currentTarget.querySelectorAll("button")[next]?.focus();
  }

  return (
    <div role="toolbar" aria-label="本文の書式" onKeyDown={move} className={className}>
      {TOOLS.map(({ name, icon: Icon, tool }, index) => (
        <button
          key={name}
          type="button"
          aria-label={name}
          title={name}
          tabIndex={index === current ? 0 : -1}
          onFocus={() => setCurrent(index)}
          onClick={() => use(tool)}
          className="grid size-control flex-none place-items-center rounded-control text-ink-muted hover:bg-control hover:text-ink"
        >
          <Icon size={17} aria-hidden />
        </button>
      ))}
    </div>
  );
}

function apply({ from, to, insert, start, end }: Edit, field: HTMLTextAreaElement) {
  field.focus();
  field.setSelectionRange(from, to);
  // 非推奨の命令だが、「元に戻す」で戻せるように書き換える方法は、ほかにない
  const done = insert
    ? document.execCommand("insertText", false, insert)
    : document.execCommand("delete");
  if (!done) {
    field.setRangeText(insert);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  }
  field.setSelectionRange(start, end);
}
