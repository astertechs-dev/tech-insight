import type { Listing } from "@/lib/api/queries";
import { type Conditions, LIST_PATH } from "@/lib/conditions";
import type { HomeView } from "@/lib/home-view";
import { LATEST_ID, LatestArticles } from "./latest-articles";
import { Main } from "./main";
import { PageTitle } from "./page-title";
import { Examples } from "./search/examples";
import { SearchBox } from "./search/search-box";
import { SkipLink } from "./skip-link";
import { SwitchLink } from "./switch-link";
import { Waiting } from "./waiting";

type HomeProps = {
  conditions: Conditions;
  listing: Listing;
  /** サーバーで読んだ、新しい記事の並べ方 */
  view: HomeView;
  /** 次の画面に見せるものを待っているか */
  waiting: boolean;
  /** 質問するか、一覧へ移ったあとに呼ぶ */
  onLeave: () => void;
  /** 記事を開いたあとに呼ぶ */
  onOpen: () => void;
};

/** はじめの画面。質問をうながし、その下に新しい記事を並べる。 */
export function Home({ conditions, listing, view, waiting, onLeave, onOpen }: HomeProps) {
  return (
    <Main>
      <PageTitle name="記事を探す" />
      {listing.items.length > 0 && (
        <SkipLink to={LATEST_ID}>質問の欄を飛ばして、新しい記事へ移る</SkipLink>
      )}
      <div className="@container flex flex-col gap-5">
        <h1 className="text-hero">何を解決したいですか？</h1>
        <SearchBox conditions={conditions} onAsk={onLeave} />
        <Examples conditions={conditions} short onAsk={onLeave} />
      </div>
      <Waiting active={waiting}>
        {conditions.q ? "探しています…" : "記事を読み込んでいます…"}
      </Waiting>
      <section aria-labelledby="latest" className="mt-8 sm:mt-10">
        <LatestArticles
          listing={listing}
          mode={conditions.mode}
          initialView={view}
          onLeave={onLeave}
          onOpen={onOpen}
        />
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
