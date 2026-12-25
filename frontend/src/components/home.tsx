import type { Listing } from "@/lib/api/queries";
import { type Conditions, LIST_PATH } from "@/lib/conditions";
import { languageOf } from "@/lib/article";
import type { ArticleSummary } from "@/lib/api/schema";
import { ArticleFacts } from "./article-facts";
import { articleLink } from "./article-link";
import { ArticleTitle } from "./article-title";
import { CategoryLinks } from "./filters/category-links";
import { Main } from "./main";
import { PageTitle } from "./page-title";
import { Examples } from "./search/examples";
import { SearchBox } from "./search/search-box";
import { SwitchLink } from "./switch-link";
import { Thumbnail } from "./thumbnail";
import { Waiting } from "./waiting";

/** はじめの画面に並べる、新しい記事の件数。3 列に並べても、2 列に並べても、多すぎない数 */
const LATEST = 9;

type HomeProps = {
  conditions: Conditions;
  listing: Listing;
  /** 次の画面に見せるものを待っているか */
  waiting: boolean;
  /** 質問するか、一覧へ移ったあとに呼ぶ */
  onLeave: () => void;
  /** 記事を開いたあとに呼ぶ */
  onOpen: () => void;
};

/** はじめの画面。質問をうながし、その下に新しい記事を並べる。 */
export function Home({ conditions, listing, waiting, onLeave, onOpen }: HomeProps) {
  return (
    <Main>
      <PageTitle name="記事を探す" />
      <div className="@container flex flex-col gap-5">
        <h1 className="text-hero">何を解決したいですか？</h1>
        <SearchBox conditions={conditions} onAsk={onLeave} />
        <Examples conditions={conditions} onAsk={onLeave} />
      </div>
      <Waiting active={waiting}>
        {conditions.q ? "探しています…" : "記事を読み込んでいます…"}
      </Waiting>
      <section aria-labelledby="latest" className="mt-11">
        <div className="flex flex-wrap items-center justify-between gap-x-6">
          <h2 id="latest" className="text-section">
            新しい記事
          </h2>
          <CategoryLinks
            categories={listing.facets.categories}
            conditions={listing.conditions}
            onChoose={onLeave}
          />
        </div>
        {listing.items.length > 0 ? (
          <ol className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(min(100%,18.125rem),1fr))] gap-x-7 gap-y-10">
            {listing.items.slice(0, LATEST).map((article) => (
              <Card
                key={article.id}
                article={article}
                // 質問していない一覧は、探し方が違っても同じものを使い回す。今の探し方を引き継ぐ
                conditions={{ ...listing.conditions, mode: conditions.mode }}
                onOpen={onOpen}
              />
            ))}
          </ol>
        ) : (
          <p className="mt-4 text-ink-faint">記事はまだありません。</p>
        )}
        <SwitchLink
          href={LIST_PATH}
          onClick={onLeave}
          className="mt-8 inline-flex min-h-control items-center font-bold underline underline-offset-3"
        >
          すべての記事を見る
        </SwitchLink>
      </section>
    </Main>
  );
}

type CardProps = { article: ArticleSummary; conditions: Conditions; onOpen: () => void };

/** 絵と、本文の書き出しの付いた記事。どこを押しても開く。 */
function Card({ article, conditions, onOpen }: CardProps) {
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
      <p
        lang={languageOf(article.excerpt)}
        className="mt-2 line-clamp-3 text-ui wrap-anywhere text-ink-muted"
      >
        {article.excerpt}
      </p>
      <ArticleFacts article={article} className="mt-2" />
    </li>
  );
}
