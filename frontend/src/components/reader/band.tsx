import { ChevronDown, ChevronUp, Link as LinkIcon, type LucideIcon, Pencil, X } from "lucide-react";
import Link from "next/link";
import { languageOf } from "@/lib/article";
import { type Conditions, editHref, hrefWith } from "@/lib/conditions";
import { BUTTON_CLASSES, LOOK_CLASSES } from "../button";
import { CopyButton } from "../copy-button";
import { KeepPlace } from "../keep-place";
import { SwitchLink } from "../switch-link";
import type { Spot } from "./spot";

/** 前後の記事へ移るボタンのある、帯の id */
export const BAND_ID = "reader-band";

const ICON_CLASSES =
  "grid size-control flex-none place-items-center rounded-control text-ink-muted hover:bg-control hover:text-ink";

type BandProps = {
  id: number;
  spot: Spot | undefined;
  conditions: Conditions;
};

/** 記事の上に留まる帯。長い記事の途中でも、前後の記事や一覧へ移れる。 */
export function Band({ id, spot, conditions }: BandProps) {
  return (
    <KeepPlace
      id={BAND_ID}
      className="sticky top-0 z-10 flex min-h-13 flex-wrap items-center gap-1 border-b border-line bg-panel px-2 sm:rounded-t-card"
    >
      {spot && (
        <>
          <Step href={spot.previous} name="前の記事" keys={["ArrowLeft", "←"]} icon={ChevronUp} />
          <Step href={spot.next} name="次の記事" keys={["ArrowRight", "→"]} icon={ChevronDown} />
          {/* 移ると現在地はボタンに残るので、どの記事になったのかを読み上げで伝える */}
          <p
            aria-live="polite"
            // 幅が足りなければ、右のボタンを次の行に送る
            className="ml-2 flex-1 text-ui break-keep text-ink-faint tabular-nums"
          >
            {spot.near !== undefined && (spot.near ? "近い記事 " : "離れた記事 ")}
            <span aria-hidden className="whitespace-nowrap">
              {spot.number.toLocaleString("ja-JP")} / {spot.total.toLocaleString("ja-JP")}
            </span>
            <span className="sr-only">
              {spot.near === false && "全体の "}
              {spot.total.toLocaleString("ja-JP")} 件のうち {spot.number.toLocaleString("ja-JP")}{" "}
              件目、
              <span lang={languageOf(spot.article.title)}>{spot.article.title}</span>
            </span>
          </p>
        </>
      )}
      <div className="ml-auto flex gap-1">
        <CopyButton
          what="リンク"
          // 開いた人の一覧は、絞り込まれていないほうがよいので、記事だけの URL にする
          text={() => new URL(`/articles/${id}`, window.location.href).href}
          icon={LinkIcon}
          className={ICON_CLASSES}
        />
        <Link
          href={editHref(conditions)}
          aria-label="編集"
          className={`${BUTTON_CLASSES} ${LOOK_CLASSES.plain} min-w-control sm:px-3.5`}
        >
          <Pencil size={15} aria-hidden />
          <span className="hidden sm:inline">編集</span>
        </Link>
        <SwitchLink
          href={hrefWith(conditions, { article: undefined })}
          aria-label="記事を閉じる"
          aria-keyshortcuts="Escape"
          title="記事を閉じる（Esc）"
          className={ICON_CLASSES}
        >
          <X size={18} aria-hidden />
        </SwitchLink>
      </div>
    </KeepPlace>
  );
}

type StepProps = {
  /** なければ、移れないことが分かるように薄くする */
  href: string | undefined;
  name: string;
  /** 近道のキーと、その見せ方 */
  keys: [key: string, shown: string];
  icon: LucideIcon;
};

function Step({ href, name, keys: [key, shown], icon: Icon }: StepProps) {
  return href ? (
    <SwitchLink
      href={href}
      aria-label={name}
      aria-keyshortcuts={key}
      title={`${name}（${shown}）`}
      className={ICON_CLASSES}
    >
      <Icon size={18} aria-hidden />
    </SwitchLink>
  ) : (
    <span aria-hidden className={`${ICON_CLASSES} pointer-events-none opacity-35`}>
      <Icon size={18} />
    </span>
  );
}
