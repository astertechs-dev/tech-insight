import { CircleAlert, CircleCheck } from "lucide-react";
import { type ReactNode, useId, useLayoutEffect, useRef } from "react";

type StoppedProps = {
  title: ReactNode;
  /** このままだとどうなるかと、次にできること */
  text: ReactNode;
  /** 決めてもらうことが、もう残っていないか */
  settled?: boolean;
  /** 見出しの右に並べるボタン */
  button?: ReactNode;
  children?: ReactNode;
};

/** 保存せずに止めたわけを伝え、どうするかを決めてもらう枠。 */
export function Stopped({ title, text, settled, button, children }: StoppedProps) {
  const id = useId();
  const section = useRef<HTMLElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const Icon = settled ? CircleCheck : CircleAlert;

  // 保存できなかったことに気づけるように、出たら、ここへ移る。画面より長くても、始めから見せる
  useLayoutEffect(() => {
    section.current?.focus({ preventScroll: true });
    head.current?.scrollIntoView({ block: "nearest" });
  }, []);

  return (
    <section
      ref={section}
      tabIndex={-1}
      aria-labelledby={id}
      className="mt-6 rounded-card border border-line-strong p-4.5 outline-none"
    >
      <div ref={head} className="flex scroll-my-6 flex-wrap items-center gap-x-3.5 gap-y-3">
        <span
          className={`grid size-11 flex-none place-items-center rounded-full bg-control ${settled ? "text-ink-muted" : "text-danger"}`}
        >
          <Icon size={22} aria-hidden />
        </span>
        <div className="min-w-0 flex-1 basis-60">
          <h2 id={id} className="text-verdict">
            {title}
          </h2>
          <p className="mt-1 text-ui text-ink-muted">{text}</p>
        </div>
        {button}
      </div>
      {children}
    </section>
  );
}
