"use client";

import { Component, createRef, type KeyboardEvent, type ReactNode } from "react";
import { articleLinkId } from "./article-link";
import { KeepPlace } from "./keep-place";
import { READER_ID } from "./reader/reader";
import { SkipLink } from "./skip-link";
import { chosenLink, leftAt, LIST_ID } from "./switch-link";
import { isReopened } from "./travel";

/** 一覧の見出しの id。質問したあとや、閉じた記事が一覧にないときに、ここへ現在地を移す */
export const RESULTS_ID = "results";

/** 一覧の行のリンク */
const ROW_LINKS = 'a[id^="article-"]';

type SplitProps = {
  /** 選んで開いた記事の番号。選ぶまでは `undefined` */
  article: number | undefined;
  /** 横に見せている記事の番号 */
  shown: number | undefined;
  /** 並んでいる一覧の条件。変わったら、一覧を始めから見せる。「戻る」で変わったら、離れたときのところを見せる */
  listKey: string;
  /** 次の一覧が届くのを待っているか */
  waiting: boolean;
  /** 一覧の見出し */
  head: ReactNode;
  /** 一覧 */
  list: ReactNode;
  /** 一覧の下に留める、質問を書く欄 */
  ask: ReactNode;
  /** 横に見せる記事 */
  reader: ReactNode;
};

/**
 * 左に一覧、右に記事を並べる。広い画面では、左右を別々に送れる。
 *
 * 狭い画面では、見出し、記事、一覧の順に、縦に並べる。記事を選んで開くと一覧を隠し、閉じると元の行に戻す。
 * 変わる直前の高さを知るには `getSnapshotBeforeUpdate` が要り、同じことのできる Hook はない。
 */
export class Split extends Component<SplitProps> {
  private readonly head = createRef<HTMLDivElement>();
  private readonly list = createRef<HTMLElement>();
  private readonly pane = createRef<HTMLDivElement>();
  /** 一覧の大きさが変わるのを見ている */
  private resized?: ResizeObserver;
  /** 一覧から最後に開いた記事と、開く直前の行の高さ。一覧が隠れても、一覧にない記事へ移っても、閉じるとここへ戻る */
  private origin?: { article: number; height: number | null };
  /** 上下の矢印キーで、一覧の中を移っているか */
  private stepping = false;
  /** 質問したので、開いていた記事の行には戻らないか */
  private restarting = false;

  componentDidMount() {
    this.remember(null);
    // 再読み込みをしたときや、ほかの画面から戻ったときに残っているのは、前に離れたときの位置。その後で送ったかもしれない
    const reopened = isReopened();
    let visible: boolean | undefined;
    // 画面を開いたときと、幅が広がって一覧が現れたときに、開いている行を見せる
    this.resized = new ResizeObserver(([list]) => {
      const now = list!.contentRect.height > 0;
      const first = visible === undefined;
      // 画面が動き出す前に、読んでいる人が一覧を送っていたら、動かさない
      if (now && !visible && !(first && list!.target.scrollTop > 0)) {
        this.showRow(this.props.article);
        if (first && reopened) this.resume();
      }
      visible = now;
    });
    this.resized.observe(this.list.current!);
  }

  componentWillUnmount() {
    this.resized?.disconnect();
  }

  getSnapshotBeforeUpdate({ article: before }: SplitProps): number | null {
    return visibleHeight(this.props.article ?? this.toReturn(before));
  }

  componentDidUpdate(before: SplitProps, _: unknown, height: number | null) {
    const { article, shown, listKey, waiting } = this.props;
    if (shown !== before.shown) this.pane.current!.scrollTop = 0;
    if (listKey === before.listKey && article === before.article) return;

    if (listKey !== before.listKey) {
      this.list.current!.scrollTop = 0;
      this.showRow(article);
    }
    if (article !== before.article) {
      if (article !== undefined) this.open(article, height);
      else if (!this.restarting) this.close(before.article!, height);
      else if (!waiting) this.list.current!.scrollTop = 0; // 同じ質問をし直した。一覧は入れ替わらない
      this.restarting = false;
    }

    this.resume();
  }

  /** 「戻る」で帰ってきた画面なら、開いている行よりも、離れたときのところを優先する。 */
  private resume() {
    const left = leftAt(this.props.listKey);
    if (left !== undefined) this.list.current!.scrollTop = left;
  }

  private open(article: number, height: number | null) {
    const reader = document.getElementById(READER_ID);
    const chosen = chosenLink();
    const top = reader?.getBoundingClientRect().top ?? 0;
    if (chosen) (chosen.closest("li") ?? chosen).scrollIntoView({ block: "nearest" });
    else if (!this.isBeside() && top < 0) window.scrollBy(0, top);
    this.showRow(article);
    this.remember(height);
    // 矢印キーで一覧の中を移っている間は、続けて移れるように、現在地を一覧に残す
    if (!this.stepping) (chosen ?? reader)?.focus({ preventScroll: true });
    this.stepping = false;
  }

  private close(closed: number, height: number | null) {
    const row = this.toReturn(closed)!;
    if (!this.focusRow(row)) return this.start();
    if (this.isBeside()) return this.showRow(row);

    const opened = row === this.origin?.article ? this.origin.height : null;
    const rect = rowOf(row)!.getBoundingClientRect();
    window.scrollBy(0, rect.top - (opened ?? height ?? (window.innerHeight - rect.height) / 2));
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

  /** 記事の行へ現在地を移す。一覧にないか、畳んである中にあれば、移れない。 */
  private focusRow(article: number): boolean {
    const link = document.getElementById(articleLinkId(article));
    link?.focus({ preventScroll: true });
    return link !== null && link === document.activeElement;
  }

  /** 左右に並べているか。並べているときだけ、一覧の中を送れる */
  private isBeside(): boolean {
    return getComputedStyle(this.list.current!).overflowY === "auto";
  }

  /** 一覧の中で見えていない行を、一覧の真ん中に見せる。 */
  private showRow(article: number | undefined) {
    const row = rowOf(article)?.getBoundingClientRect();
    if (!row || row.height === 0 || !this.isBeside()) return;
    const list = this.list.current!;
    const frame = list.getBoundingClientRect();
    if (row.top >= frame.top && row.bottom <= frame.bottom) return;
    list.scrollTop += row.top - frame.top - (frame.height - row.height) / 2;
  }

  /** 質問した答えや、選んだ一覧を、始めから見せる。左右に並べた一覧は、見せるものが決まったときに、始めに戻す。 */
  start() {
    this.restarting = this.props.article !== undefined;
    this.head.current!.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  /** はじめの画面から記事を開いたときに、記事を始めから見せる。 */
  startReading() {
    window.scrollTo(0, 0);
    document.getElementById(READER_ID)?.focus({ preventScroll: true });
  }

  /** 一覧の、始めの行を見せる。左右に並べた一覧は、次のものが届いたときに、始めに戻す。 */
  showList() {
    if (!this.isBeside()) this.list.current!.scrollIntoView();
  }

  /** 左右に並べていれば、記事を開いたまま、一覧へ現在地を移す。並べていなければ、何もせずに `false` を返す。 */
  returnToList(): boolean {
    if (!this.isBeside()) return false;
    const { shown } = this.props;
    if (shown !== undefined && this.focusRow(shown)) this.showRow(shown);
    else this.head.current!.focus();
    return true;
  }

  /** 一覧の行の上で上下の矢印キーを押したら、隣の記事を開く。 */
  private readonly step = (event: KeyboardEvent<HTMLElement>) => {
    const { key, target, altKey, ctrlKey, metaKey, shiftKey } = event;
    const by = { ArrowUp: -1, ArrowDown: 1 }[key];
    if (!by || altKey || ctrlKey || metaKey || shiftKey || !this.isBeside()) return;
    // 畳んである中の行には、現在地を移せない
    const links = [...this.list.current!.querySelectorAll<HTMLElement>(ROW_LINKS)].filter(
      (link) => !link.closest("details:not([open])"),
    );
    const at = links.indexOf(target as HTMLElement);
    const next = links[at + by];
    if (at < 0 || !next) return;

    event.preventDefault();
    if (event.repeat) return; // 押し続けている間も移ると、「戻る」を押す回数が増えすぎる
    this.stepping = true;
    next.focus({ preventScroll: true });
    next.click();
  };

  render() {
    const { article, listKey, head, list, ask, reader } = this.props;
    // 左の列に並べるもの。狭い画面では、記事を開いている間は隠す
    const column = `beside:col-start-1 ${article === undefined ? "" : "max-beside:hidden"}`;
    // 記事の下の空け方。狭い画面で質問した後は、記事の下に一覧が続くので、留まっている質問の欄だけを避ける
    const below =
      article === undefined
        ? "beside:in-has-data-notice:pb-24 max-beside:roomy:**:scroll-mb-24"
        : "in-has-data-notice:pb-24";
    return (
      <main className="flex w-full flex-1 flex-col reading-visual beside:grid beside:min-h-120 beside:basis-0 beside:grid-cols-[25rem_minmax(0,1fr)] beside:grid-rows-[auto_minmax(15rem,1fr)_auto] wide:grid-cols-[30rem_minmax(0,1fr)]">
        {reader && (
          <SkipLink to={READER_ID} className="hidden beside:block">
            一覧を飛ばして、記事へ移る
          </SkipLink>
        )}
        <div
          className={`@container relative z-15 order-1 border-b border-line px-gutter pt-6 ${column}`}
        >
          <div
            ref={this.head}
            id={RESULTS_ID}
            role="group"
            aria-label="結果と絞り込み"
            tabIndex={-1}
            className="outline-none"
          >
            {head}
          </div>
        </div>
        <section
          ref={this.list}
          id={LIST_ID}
          aria-label="記事の一覧"
          data-key={listKey}
          onKeyDown={this.step}
          // 下に留まる欄に、移った先が隠れないようにする。お知らせを見せている間は、終わりまで送れば、
          // その後ろに何も残らないように、終わりを空ける
          className={`@container order-3 scrollbar-thin beside:overflow-y-auto max-beside:roomy:**:scroll-mb-24 max-beside:roomy:in-has-data-notice:pb-24 ${column}`}
        >
          {list}
        </section>
        <div
          // お知らせを、下に留めた質問の欄に重ねないために使う
          data-list={article === undefined ? "always" : "beside"}
          className={`z-10 order-4 mt-auto border-t border-line bg-ground px-gutter pt-3 pb-4 max-beside:not-roomy:in-has-data-notice:pb-24 max-beside:roomy:sticky max-beside:roomy:bottom-0 ${column}`}
        >
          {ask}
        </div>
        <div
          ref={this.pane}
          className={`order-2 min-w-0 border-line in-has-data-notice:scroll-pb-24 max-beside:border-b beside:col-start-2 beside:row-span-3 beside:row-start-1 beside:overflow-y-auto beside:border-l ${below}`}
        >
          {/* 消した記事の代わりに見せる記事がなければ、記事ごとなくなる */}
          <KeepPlace to={this.head} className="contents">
            {reader}
          </KeepPlace>
        </div>
      </main>
    );
  }
}

const rowOf = (article: number | undefined) =>
  article === undefined ? null : document.getElementById(articleLinkId(article))?.closest("li");

/** 行が少しでも見えていれば、画面の上からの高さを答える。端で切れている行も、押して開ける。 */
function visibleHeight(article: number | undefined): number | null {
  const row = rowOf(article)?.getBoundingClientRect();
  const visible = row && row.height > 0 && row.bottom > 0 && row.top < window.innerHeight;
  return visible ? row.top : null;
}
