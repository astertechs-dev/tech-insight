import type { Listing } from "@/lib/api/queries";
import type { ArticleSummary } from "@/lib/api/schema";
import { languageOf } from "@/lib/article";
import type { Conditions } from "@/lib/conditions";
import type { HomeView } from "@/lib/home-view";
import { ArticleFacts } from "./article-facts";
import { articleLink, ROW_CLASSES } from "./article-link";
import { ArticleTitle } from "./article-title";
import { CategoryLinks } from "./filters/category-links";
import { OPTION_CLASSES } from "./segments";
import { Thumbnail } from "./thumbnail";
import { chooseHomeView, useHomeView } from "./use-home-view";

/** 並べた記事の id。続けて並ぶものを飛ばして、ここへ移れるようにする */
export const LATEST_ID = "latest-articles";

/** カードにして並べる件数。3 列に並べても、2 列に並べても、多すぎない数。一覧では、届いたものをすべて並べる */
const CARDS = 9;

const VIEWS = [
  ["cards", "カード"],
  ["list", "一覧"],
] as const;

type LatestArticlesProps = {
  listing: Listing;
  /** 記事を開いたあとも引き継ぐ、探し方 */
  mode: Conditions["mode"];
  /** サーバーで読んだ並べ方 */
  initialView: HomeView;
  /** カテゴリを選んで、一覧へ移ったあとに呼ぶ */
  onLeave: () => void;
  /** 記事を開いたあとに呼ぶ */
  onOpen: () => void;
};

/** はじめの画面に並べる、新しい記事。カードと一覧の、どちらかを選べる。 */
export function LatestArticles({
  listing,
  mode,
  initialView,
  onLeave,
  onOpen,
}: LatestArticlesProps) {
  const view = useHomeView(initialView);
  // 質問していない一覧は、探し方が違っても同じものを使い回す。今の探し方を引き継ぐ
  const conditions = { ...listing.conditions, mode };
  const list = { id: LATEST_ID, "aria-labelledby": "latest" };
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-6">
        <div className="flex flex-wrap items-center gap-x-4">
          <h2 id="latest" className="text-section">
            新しい記事
          </h2>
          {listing.items.length > 0 && <ViewSwitch view={view} />}
        </div>
        <CategoryLinks
          categories={listing.facets.categories}
          conditions={listing.conditions}
          onChoose={onLeave}
        />
      </div>
      {listing.items.length === 0 ? (
        <p className="mt-4 text-ink-faint">記事はまだありません。</p>
      ) : view === "list" ? (
        <ol {...list} className="@container mt-4 scroll-mt-24 border-t border-line">
          {listing.items.map((article) => (
            <Row key={article.id} article={article} conditions={conditions} onOpen={onOpen} />
          ))}
        </ol>
      ) : (
        <ol
          {...list}
          className="mt-4 grid scroll-mt-24 grid-cols-[repeat(auto-fill,minmax(min(100%,18.125rem),1fr))] gap-x-7 gap-y-10"
        >
          {listing.items.slice(0, CARDS).map((article) => (
            <Card key={article.id} article={article} conditions={conditions} onOpen={onOpen} />
          ))}
        </ol>
      )}
    </>
  );
}

/** 並べ方を選ぶボタン。 */
function ViewSwitch({ view }: { view: HomeView }) {
  return (
    <div role="group" aria-label="並べ方" className="flex flex-wrap gap-1 text-ui">
      {VIEWS.map(([value, name]) => (
        <button
          key={value}
          type="button"
          aria-pressed={value === view}
          onClick={() => chooseHomeView(value)}
          className={OPTION_CLASSES}
        >
          {name}
        </button>
      ))}
    </div>
  );
}

type ItemProps = { article: ArticleSummary; conditions: Conditions; onOpen: () => void };

/** 絵と、本文の書き出しの付いた記事。どこを押しても開く。 */
function Card({ article, conditions, onOpen }: ItemProps) {
  return (
    <li className="group relative min-w-0">
      <Thumbnail article={article} />
      <div className="mt-3.5">
        <ArticleTitle
          as="h3"
          title={article.title}
          look="card"
          link={{ ...articleLink(article.id, conditions), onClick: onOpen }}
        />
      </div>
      <Excerpt text={article.excerpt} className="mt-2 line-clamp-3" />
      <ArticleFacts article={article} className="mt-2" />
    </li>
  );
}

/** 小さな絵の付いた 1 行。幅があれば、本文の書き出しを右に置く。 */
function Row({ article, conditions, onOpen }: ItemProps) {
  return (
    <li
      className={`${ROW_CLASSES} flex items-start gap-4 border-b border-line px-3 py-3 @3xl:items-center @3xl:gap-5`}
    >
      {/* 文字を大きくしても、題名の場所が残るようにする */}
      <Thumbnail article={article} className="w-[min(7rem,30%)] flex-none" />
      <div className="grid min-w-0 flex-1 gap-x-8 gap-y-1 @3xl:grid-cols-2 @3xl:items-center">
        <div className="min-w-0">
          <ArticleTitle
            as="h3"
            title={article.title}
            link={{ ...articleLink(article.id, conditions), onClick: onOpen }}
          />
          <ArticleFacts article={article} className="mt-0.5" />
        </div>
        <Excerpt text={article.excerpt} className="line-clamp-2 @3xl:line-clamp-3" />
      </div>
    </li>
  );
}

/** 本文の書き出し。 */
function Excerpt({ text, className }: { text: string; className: string }) {
  return (
    <p lang={languageOf(text)} className={`text-ui wrap-anywhere text-ink-muted ${className}`}>
      {text}
    </p>
  );
}
