import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { articlesQuery, type Listing, type Ranking } from "@/lib/api/queries";
import { hrefWith } from "@/lib/conditions";
import { ArticleTitle } from "../article-title";
import { Grain } from "../category";
import { SwitchLink } from "../switch-link";
import { ArticleFacts } from "../article-facts";
import type { Grain as Drawn } from "./layout";

/** この時間とどまった粒の記事だけを尋ねる。図の上を通り過ぎるだけで、何十回も尋ねることがないようにする */
const PAUSE_MS = 100;

type ArticleTipProps = {
  ranking: Ranking;
  grain: Drawn;
  /** 1 粒で表す記事の数 */
  unit: number;
};

/**
 * 粒が表す記事。図の元になる答えには件数しかないので、触れてから、その記事のあるページを受け取る。
 *
 * 題名も本文も同じ記事が、別のカテゴリにもあると、番号が 1 つずれて、隣の粒の記事を答えることがある。
 */
export function ArticleTip({ ranking, grain, unit }: ArticleTipProps) {
  const { conditions, per_page } = ranking;
  const { category, rank = 0 } = grain;
  // カテゴリで絞り込むと、同じカテゴリの中での番号が、そのまま並ぶ順になる
  const page = Math.floor(rank / per_page) + 1;
  const [paused, setPaused] = useState<Drawn>();
  const { data, isError } = useQuery({
    ...articlesQuery({ ...conditions, category, page }),
    enabled: paused === grain,
  });
  const hit = data?.kind === "ranking" ? data.items[rank % per_page] : undefined;

  useEffect(() => {
    const timer = setTimeout(() => setPaused(grain), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [grain]);

  if (isError) return <p className="text-ui">題名を受け取れませんでした</p>;
  if (!hit) return <Skeleton />;

  const { article } = hit;
  return (
    <>
      <ArticleTitle
        as="p"
        title={article.title}
        look="related"
        link={{ href: hrefWith(conditions, { article: article.id }) }}
      />
      <ArticleFacts article={article} className="mt-1.5" />
      {unit > 1 && <p className="mt-1">など、近さの似た {unit} 件</p>}
    </>
  );
}

function Skeleton() {
  return (
    <div aria-hidden className="space-y-2 py-1 motion-safe:animate-pulse">
      <div className="h-3.5 w-11/12 rounded-full bg-control" />
      <div className="h-3.5 w-7/12 rounded-full bg-control" />
      <div className="h-3 w-9/12 rounded-full bg-control" />
    </div>
  );
}

type CategoryTipProps = {
  listing: Listing;
  name: string;
  /** 絞り込んだあとに呼ぶ */
  onChoose: () => void;
};

/** 粒の山が表すカテゴリと、その件数。 */
export function CategoryTip({ listing, name, onChoose }: CategoryTipProps) {
  const { conditions, facets } = listing;
  const count = facets.categories.find((category) => category.name === name)?.count ?? 0;

  return (
    <>
      <p className="flex items-center gap-2 text-ui">
        <Grain category={name} className="size-2.75" />
        <SwitchLink
          href={hrefWith(conditions, { category: name })}
          onClick={onChoose}
          className="min-w-0 flex-1 truncate font-bold after:absolute after:inset-0"
        >
          {name}
        </SwitchLink>
        <span>
          <span className="text-count tabular-nums">{count.toLocaleString("ja-JP")}</span> 件
        </span>
      </p>
      <p className="mt-1 text-ink-faint">押すと、このカテゴリに絞り込みます</p>
    </>
  );
}
