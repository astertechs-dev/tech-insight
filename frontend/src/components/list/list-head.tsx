import type { Articles } from "@/lib/api/queries";
import { chosenFilters, type Conditions, listName } from "@/lib/conditions";
import { FilterBar } from "../filters/filter-bar";
import { PageTitle } from "../page-title";
import { MethodLinks } from "../search/method-links";
import { Verdict } from "../search/verdict";
import { Waiting } from "../waiting";
import { ListStatus } from "./list-status";
import { SortSwitch } from "./sort-switch";

type ListHeadProps = {
  /** まだ届いていなければ `undefined` */
  articles: Articles | undefined;
  conditions: Conditions;
  /** 次の一覧を待っているか */
  waiting: boolean;
  /** 受け取れなかったか。理由は、一覧のところで伝える */
  failed: boolean;
  /** 探し方を変えたり、答えの案内で探し直したりしたあとに呼ぶ */
  onAsk: () => void;
};

/** 何が並んでいるのかを伝え、絞り込みを選ぶところ。 */
export function ListHead({ articles, conditions, waiting, failed, onAsk }: ListHeadProps) {
  const { q, mode, page, article } = conditions;
  // 記事を開いている間は、記事の題名が、画面の見出しになる
  const Title = article === undefined ? "h1" : "h2";
  return (
    <>
      {article === undefined && <PageTitle name={nameOfPage(conditions, page)} />}
      <Title className="line-clamp-3 text-question wrap-anywhere">
        {q && mode === "semantic" ? q : listName(conditions)}
      </Title>
      <Waiting active={waiting}>{q ? "探しています…" : "記事を読み込んでいます…"}</Waiting>
      <div
        aria-busy={waiting}
        className="mt-3 flex flex-col gap-1 pb-1 transition-opacity aria-busy:opacity-60 aria-busy:delay-150"
      >
        {!failed && <ListStatus articles={articles} />}
        {articles && articles.kind !== "listing" && (
          <Verdict articles={articles} conditions={conditions} onAsk={onAsk} />
        )}
        {articles && (
          <FilterBar facets={articles.facets} conditions={conditions}>
            {q ? (
              <MethodLinks conditions={conditions} onChoose={onAsk} />
            ) : (
              <SortSwitch conditions={conditions} />
            )}
          </FilterBar>
        )}
      </div>
    </>
  );
}

/** ブラウザーのタブに出す、一覧の名前。 */
function nameOfPage(conditions: Conditions, page: number): string {
  // 質問していなければ、名前に絞り込みが入っている
  const filters = conditions.q ? chosenFilters(conditions).map(({ name }) => name) : [];
  const details = page > 1 ? [...filters, `${page} ページ目`] : filters;
  const name = listName(conditions);
  return details.length > 0 ? `${name}（${details.join("、")}）` : name;
}
