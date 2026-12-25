import type { ArticleSummary } from "@/lib/api/schema";
import { splitTitle, technologyOf } from "@/lib/article";

const CATEGORY_CLASSES: Record<string, string> = {
  "AI/ML": "bg-ai text-on-category",
  Backend: "bg-backend text-on-category",
  DevOps: "bg-devops text-on-devops",
  Frontend: "bg-frontend text-on-category",
};
/** あとから増えたカテゴリは、色が決まるまで灰色で表す */
const OTHER_CLASSES = "bg-control text-ink-muted";

const FRAME_CLASSES =
  "@container relative block overflow-hidden rounded-thumbnail forced-colors:border";

const colorOf = (category: string) => CATEGORY_CLASSES[category] ?? OTHER_CLASSES;

type ThumbnailProps = {
  article: Pick<ArticleSummary, "title" | "category">;
  className?: string;
};

/** 記事の絵。技術の名前を大きく書く。題名から読み取れなければ、カテゴリの名前にする。 */
export function Thumbnail({ article, className = "" }: ThumbnailProps) {
  const name = nameOf(article);
  return (
    <span
      aria-hidden
      className={`aspect-video ${FRAME_CLASSES} ${colorOf(article.category)} ${className}`}
    >
      <Ornament name={name} className="-top-[14cqi] -right-[3cqi] text-ornament" />
      <span
        style={{ fontSize: `${sizeOf(name)}cqi` }}
        className="absolute right-[4cqi] bottom-[6cqi] left-[7cqi] truncate leading-tight font-semibold"
      >
        {name}
      </span>
    </span>
  );
}

/** 開いている記事の上に置く、横に長い絵。 */
export function Banner({ article, className = "" }: ThumbnailProps) {
  const name = nameOf(article);
  return (
    <div
      aria-hidden
      className={`h-30 beside:h-44 ${FRAME_CLASSES} ${colorOf(article.category)} ${className}`}
    >
      <Ornament name={name} className="-top-15 -right-2.5 text-ornament-wide" />
      <span
        style={{ fontSize: `min(4.75rem, ${Math.min(12, sizeOf(name))}cqi)` }}
        className="absolute right-5 bottom-4 left-5 truncate leading-tight font-semibold beside:bottom-6 beside:left-9"
      >
        {name}
      </span>
    </div>
  );
}

/** 題名の主題を、そのまま入れた絵。絵のほかに題名を書かないところに使う。 */
export function Cover({ article, className = "" }: ThumbnailProps) {
  const [main] = splitTitle(article.title);
  return (
    <span className={`aspect-video ${FRAME_CLASSES} ${colorOf(article.category)} ${className}`}>
      <span className="absolute inset-x-[7cqi] bottom-[6cqi] line-clamp-3 text-cover wrap-anywhere">
        {main.map(({ text }) => text).join("")}
      </span>
    </span>
  );
}

/** 名前のはじめの 2 文字を、地の模様にする。読ませるものではない。 */
function Ornament({ name, className }: { name: string; className: string }) {
  return (
    <span data-ornament className={`absolute whitespace-nowrap opacity-9 ${className}`}>
      {[...name].slice(0, 2).join("")}
    </span>
  );
}

const nameOf = ({ title, category }: ThumbnailProps["article"]) => technologyOf(title) ?? category;

/** 名前が枠に収まる文字の大きさ。枠の幅の何 % かで答える。 */
export function sizeOf(name: string): number {
  // かなや漢字は、英字のおよそ 1.7 倍の幅がある
  const width = [...name].reduce((sum, letter) => sum + (letter <= "\u024f" ? 0.6 : 1), 0);
  return Math.max(6, Math.min(15, 84 / width));
}
