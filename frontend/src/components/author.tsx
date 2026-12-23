export function Author({ name }: { name: string }) {
  return (
    <span className="flex min-w-0 items-center gap-1.75">
      <span
        aria-hidden
        className="grid size-5 flex-none place-items-center rounded-full bg-control text-tiny font-bold text-ink-muted inset-ring inset-ring-line-strong"
      >
        {[...name][0]}
      </span>
      <span className="truncate">{name}</span>
    </span>
  );
}
