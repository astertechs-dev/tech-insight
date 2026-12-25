/** 並んだものの中から 1 つを選ぶ部品の見た目。選んでいるものは、地に色を付けて太字にする。 */
export const SEGMENTS_CLASSES =
  "flex flex-wrap rounded-control bg-inset text-ui text-ink-muted inset-ring inset-ring-line-strong";

export const SEGMENT_CLASSES =
  "flex min-h-control items-center justify-center rounded-control px-3.5 hover:text-ink chosen:bg-chosen chosen:font-bold chosen:text-ink chosen:inset-ring chosen:inset-ring-line-strong";

/** 見出しのそばに置く、小さな選択肢の見た目。枠で囲まない */
export const OPTION_CLASSES =
  "flex min-h-control items-center rounded-control px-2 whitespace-nowrap text-ink-faint hover:text-ink chosen:bg-chosen chosen:font-bold chosen:text-ink chosen:inset-ring chosen:inset-ring-transparent";
