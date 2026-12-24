"use client";

import { Component, createRef, type ReactNode } from "react";
import { jump } from "@/lib/jump";
import { articleLinkId } from "./article-link";
import { BUTTON_CLASSES, LOOK_CLASSES } from "./button";
import { BAND_ID } from "./reader/band";
import { READER_ID } from "./reader/reader";
import { chosenLink } from "./switch-link";

/** 閉じた記事が一覧にないときに現在地を移す、一覧の id */
export const RESULTS_ID = "results";

type SideBySideProps = {
  /** 開いている記事の番号 */
  article: number | undefined;
  /** 開いている記事。なければ、一覧だけを見せる */
  reader: ReactNode;
  /** 一覧の側 */
  children: ReactNode;
};

/**
 * 一覧の横に、開いた記事を並べる。横に並べられない画面では、記事を閉じるまで一覧を隠す。
 *
 * 開くときは、その記事の行を、送って届く限り、画面の同じ高さに残す。閉じると、開く前の高さに戻す。
 * 変わる直前の高さを知るには `getSnapshotBeforeUpdate` が要り、同じことのできる Hook はない。
 */
export class SideBySide extends Component<SideBySideProps> {
  private readonly pane = createRef<HTMLDivElement>();
  /** 一覧の側の大きさが変わるのを見ている */
  private resized?: ResizeObserver;
  /** 一覧から最後に開いた記事と、開く直前の行の高さ。一覧が隠れても、一覧にない記事へ移っても、閉じるとここへ戻る */
  private origin?: { article: number; height: number | null };

  componentDidMount() {
    this.remember(null);
    let shown = false;
    // 画面を開いたときと、幅が広がって一覧が現れたときに、開いている行を見せる
    this.resized = new ResizeObserver(([pane]) => {
      const { article } = this.props;
      const visible = pane!.contentRect.height > 0;
      if (visible && !shown && article !== undefined) this.keepRow(article, visibleHeight(article));
      shown = visible;
    });
    if (this.pane.current) this.resized.observe(this.pane.current);
  }

  componentWillUnmount() {
    this.resized?.disconnect();
  }

  getSnapshotBeforeUpdate({ article: before }: SideBySideProps): number | null {
    return visibleHeight(this.props.article ?? this.toReturn(before));
  }

  componentDidUpdate({ article: before }: SideBySideProps, _: unknown, height: number | null) {
    const { article } = this.props;
    if (article === before) return;

    if (article !== undefined) {
      const reader = document.getElementById(READER_ID);
      const chosen = chosenLink();
      const top = reader?.getBoundingClientRect().top ?? 0;
      if (chosen) chosen.scrollIntoView({ block: "nearest" });
      else if (top < 0) window.scrollBy(0, top);
      this.keepRow(article, height);
      this.remember(height);
      // 帯のボタンで前後の記事へ移ったときは、続けて移れるように、現在地をそのままにする
      const stepping = document.getElementById(BAND_ID)?.contains(document.activeElement);
      const place = chosen ?? (stepping ? null : reader);
      place?.focus({ preventScroll: true });
    } else if (before !== undefined) {
      const row = this.toReturn(before)!;
      const opened = row === this.origin?.article ? this.origin.height : null;
      const link = document.getElementById(articleLinkId(row));
      link?.focus({ preventScroll: true });
      if (link && link === document.activeElement) {
        this.keepRow(row, opened ?? height);
        link.scrollIntoView({ block: "nearest" }); // 上に留まる入力欄の下に、隠れないようにする
      } else {
        // 一覧にないか、畳んである中にある
        document.getElementById(RESULTS_ID)?.focus({ preventScroll: true });
        window.scrollTo(0, 0);
      }
    }
  }

  /** 開いている記事が一覧にあれば、閉じたときに戻るところとして覚える。 */
  private remember(height: number | null) {
    const { article } = this.props;
    if (article === undefined || !rowOf(article)) return;
    // 一覧が隠れている間に同じ記事へ戻ってきたら、はじめに開いたときの高さを残す
    if (height !== null || article !== this.origin?.article) this.origin = { article, height };
  }

  /** 記事を閉じたときに戻る行。その記事が一覧になければ、一覧から最後に開いた記事の行にする。 */
  private toReturn(closed: number | undefined): number | undefined {
    return rowOf(closed) ? closed : (this.origin?.article ?? closed);
  }

  /** 一覧の側を送って、`target` を上に見せる。省くと、いちばん上に戻す。読んでいる記事は動かさない。 */
  scrollList(target?: HTMLElement) {
    const pane = this.pane.current;
    if (this.props.article === undefined) {
      if (target) target.scrollIntoView();
      else window.scrollTo(0, 0);
    } else if (pane) {
      const top = target
        ? target.getBoundingClientRect().top - pane.getBoundingClientRect().top
        : -pane.scrollTop;
      pane.scrollBy(0, top);
    }
  }

  /** 行を、画面のその高さに置く。見えていなかった行は、真ん中に置く。 */
  private keepRow(article: number, height: number | null) {
    const row = rowOf(article)?.getBoundingClientRect();
    if (!row) return;
    const target = height ?? (window.innerHeight - row.height) / 2;
    const frame = this.props.article === undefined ? window : this.pane.current;
    frame?.scrollBy(0, row.top - target);
  }

  render() {
    const { article, reader, children } = this.props;
    const reading = article !== undefined;
    return (
      <div
        className={
          reading
            ? "beside:grid beside:grid-cols-[26.5rem_minmax(0,1fr)] beside:items-start beside:gap-6"
            : undefined
        }
      >
        {reading && (
          <div className="z-30 hidden beside:absolute beside:block">
            <a
              href={`#${READER_ID}`}
              onClick={jump}
              className={`sr-only focus:not-sr-only focus:px-3.5 ${BUTTON_CLASSES} ${LOOK_CLASSES.primary}`}
            >
              一覧を飛ばして、記事へ移る
            </a>
          </div>
        )}
        <div
          ref={this.pane}
          // 左右に少し広げて、現在地の枠が切れないようにする
          className={
            reading
              ? "-mx-1.5 hidden scrollbar-thin overflow-y-auto px-1.5 pb-3.5 beside:sticky beside:top-0 beside:block beside:max-h-dvh"
              : undefined
          }
        >
          {children}
        </div>
        {reader}
      </div>
    );
  }
}

const rowOf = (article: number | undefined) =>
  article === undefined ? null : document.getElementById(articleLinkId(article))?.closest("li");

/** 行の全体が見えていれば、画面の上からの高さを答える。 */
function visibleHeight(article: number | undefined): number | null {
  const row = rowOf(article)?.getBoundingClientRect();
  const visible = row && row.height > 0 && row.top >= 0 && row.bottom <= window.innerHeight;
  return visible ? row.top : null;
}
