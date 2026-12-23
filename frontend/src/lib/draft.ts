import type { ArticleInput } from "./api/schema";

/** 書きかけの記事。どの項目も、欄に書いたままの文字で持つ */
export type Draft = Omit<ArticleInput, "published_at"> & {
  /** 日本時間の日時。例: `2026-01-31T09:00`。なければ、公開したときの日時にする */
  published_at: string | undefined;
};

export const EMPTY_DRAFT: Draft = {
  title: "",
  content: "",
  author: "",
  category: "",
  published_at: undefined,
};

type Kept = {
  draft: Draft;
  /** ブラウザーに残せたか。残さない設定になっているか、空きがなければ、残せない */
  saved: boolean;
};

/**
 * 書きかけの記事を、ブラウザーに残す。閉じても、再読み込みしても、続きから書ける。
 *
 * 2 つのタブで開くと、どちらにも同じものが見える。別々に書いて、後から残したほうが先のものを消すことはない。
 */
export class DraftStore {
  private readonly key: string;
  private readonly watchers = new Set<() => void>();
  private kept?: Kept;

  /** @param name どの記事の書きかけか */
  constructor(name: string) {
    this.key = `draft:${name}`;
  }

  read = (): Kept => (this.kept ??= this.load());

  write(changes: Partial<Draft>) {
    const draft = { ...this.read().draft, ...changes };
    this.kept = { draft, saved: this.save(draft) };
    this.watchers.forEach((notify) => notify());
  }

  /**
   * 公開した記事を、ブラウザーから消す。続けて書く人のために、著者の名前だけを残す。
   *
   * 次の画面へ移るまでに欄が空になるのを見せないように、`read` で読めるものは変えない。
   */
  finish() {
    this.save({ ...EMPTY_DRAFT, author: this.read().draft.author });
  }

  /** 書きかけが変わるたびに `notify` を呼ぶ。答えた関数を呼ぶと、やめる。 */
  watch = (notify: () => void) => {
    const reload = ({ key }: StorageEvent) => {
      if (key !== this.key && key !== null) return; // すべてを消したときは null になる
      this.kept = undefined;
      notify();
    };
    this.watchers.add(notify);
    window.addEventListener("storage", reload); // ほかのタブで変わったときに届く
    return () => {
      this.watchers.delete(notify);
      window.removeEventListener("storage", reload);
    };
  };

  private load(): Kept {
    try {
      return { draft: parse(window.localStorage.getItem(this.key)), saved: true };
    } catch {
      return { draft: EMPTY_DRAFT, saved: false };
    }
  }

  private save(draft: Draft): boolean {
    try {
      window.localStorage.setItem(this.key, JSON.stringify(draft));
      return true;
    } catch {
      return false;
    }
  }
}

/** ブラウザーに残っていたものを読み取る。読めなければ、何も残っていなかったものとする。 */
function parse(text: string | null): Draft {
  try {
    return toDraft(JSON.parse(text ?? "{}"));
  } catch {
    return EMPTY_DRAFT;
  }
}

/** 知らない項目や、文字ではない値は、書かれていないものとする。 */
function toDraft(value: unknown): Draft {
  const written = Object.entries(value ?? {}).filter(
    ([field, text]) => field in EMPTY_DRAFT && typeof text === "string",
  );
  return { ...EMPTY_DRAFT, ...Object.fromEntries(written) };
}

/** API に送る形にする。 */
export function toInput({ published_at, ...draft }: Draft): ArticleInput {
  return { ...draft, published_at: published_at ?? new Date().toISOString() };
}
