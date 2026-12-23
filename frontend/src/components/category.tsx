/** 見分けるための色。あとから増えたカテゴリは、色が決まるまで灰色で表す */
const CATEGORY_CLASSES: Record<string, string> = {
  "AI/ML": "text-ai",
  Backend: "text-backend",
  DevOps: "text-devops",
  Frontend: "text-frontend",
};

export function categoryColor(category: string): string {
  return CATEGORY_CLASSES[category] ?? "text-ink-faint";
}

/** 記事 1 件を表す粒。カテゴリの色で塗る。 */
export function Grain({ category, className = "" }: { category: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={`flex-none rounded-full bg-current ${categoryColor(category)} ${className}`}
    />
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
