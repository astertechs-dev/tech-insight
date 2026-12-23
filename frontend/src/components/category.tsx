import type { ComponentProps } from "react";

const CATEGORY_CLASSES: Record<string, string> = {
  "AI/ML": "text-ai",
  Backend: "text-backend",
  DevOps: "text-devops",
  Frontend: "text-frontend",
};

/**
 * カテゴリを見分けるための色。あとから増えたカテゴリは、色が決まるまで灰色で表す。
 *
 * 色で見分けるものなので、OS の高コントラストでも、この色のまま見せる。
 */
export function categoryColor(category: string): string {
  return `forced-color-adjust-none ${CATEGORY_CLASSES[category] ?? "text-ink-faint"}`;
}

type GrainProps = ComponentProps<"span"> & { category: string };

/** 記事 1 件を表す粒。カテゴリの色で塗る。 */
export function Grain({ category, className = "", ...props }: GrainProps) {
  return (
    <span
      aria-hidden
      className={`flex-none rounded-full bg-current ${categoryColor(category)} ${className}`}
      {...props}
    />
  );
}

/** 記事の画面の、いちばん目立つカテゴリの名前。 */
export function CategoryBadge({ name }: { name: string }) {
  return (
    <span
      className={`inline-flex max-w-full rounded-full px-3 py-1 text-ui font-bold bg-category ${categoryColor(name)}`}
    >
      <span className="truncate text-on-category">{name}</span>
    </span>
  );
}

export function CategoryTag({ name }: { name: string }) {
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-full py-px pr-2.25 pl-1.75 inset-ring inset-ring-line">
      <Grain category={name} className="size-2.25" />
      <span className="truncate">{name}</span>
    </span>
  );
}
