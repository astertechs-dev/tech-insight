export function Author({ name }: { name: string }) {
  return (
    <span className="inline-flex items-center gap-1.75 whitespace-nowrap">
      <span
        aria-hidden
        className="grid size-5 place-items-center rounded-full bg-control text-tiny font-bold text-ink-muted inset-ring inset-ring-line-strong"
      >
        {[...name][0]}
      </span>
      {name}
    </span>
  );
}
