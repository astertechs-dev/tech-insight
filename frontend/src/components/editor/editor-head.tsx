import { CircleAlert } from "lucide-react";
import type { ReactNode, RefObject } from "react";
import { KeepPlace } from "../keep-place";

type EditorHeadProps = {
  name: string;
  /** 見出しへ現在地を移せるように、見出しを入れておくところ */
  heading?: RefObject<HTMLHeadingElement | null>;
  /** 書きかけが、どうなるか */
  note: string;
  /** 書きかけをブラウザーに残せなければ、`note` の代わりに、そのことを伝える */
  saved: boolean;
  /** 右に並べるボタン */
  children: ReactNode;
};

/** 書く画面の見出し。 */
export function EditorHead({ name, heading, note, saved, children }: EditorHeadProps) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div>
        <h1 ref={heading} tabIndex={-1} className="text-heading">
          {name}
        </h1>
        {saved ? (
          <p className="mt-1 text-ui text-ink-faint">{note}</p>
        ) : (
          <p role="alert" className="mt-1 flex items-center gap-1.5 text-ui text-danger">
            <CircleAlert size={15} aria-hidden className="flex-none" />
            このブラウザーには、書きかけを残せません。閉じると消えます。
          </p>
        )}
      </div>
      <KeepPlace className="flex flex-wrap gap-2">{children}</KeepPlace>
    </div>
  );
}
