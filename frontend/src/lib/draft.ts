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

/** ブラウザーに残すもの */
type Kept = {
  draft: Draft;
  /** 消したもの。次に何かを書くまでは、元に戻せる */
  cleared: Draft | undefined;
};

/** 書いている記事の、今の様子 */
type Writing = Kept & {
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
  private writing?: Writing;

  /** @param name どの記事の書きかけか */
  constructor(name: string) {
    this.key = `draft:${name}`;
  }

  read = (): Writing => (this.writing ??= this.load());

  write(changes: Partial<Draft>) {
    this.update(this.save({ draft: { ...this.read().draft, ...changes }, cleared: undefined }));
  }

  /** すべて消す。`cleared` を書き込むと、元に戻せる。 */
  clear() {
    this.update(this.save({ draft: EMPTY_DRAFT, cleared: this.read().draft }));
  }

  /**
   * 公開した記事を、ブラウザーから消す。続けて書く人のために、著者の名前だけを残す。
   *
   * 次の画面へ移るまでに欄が空になるのを見せないように、`read` で読めるものは変えない。
   */
  finish() {
    const { author } = this.read().draft;
    this.save({ draft: { ...EMPTY_DRAFT, author }, cleared: undefined });
  }

  /** 書きかけが変わるたびに `notify` を呼ぶ。答えた関数を呼ぶと、やめる。 */
  watch = (notify: () => void) => {
    const reload = ({ key }: StorageEvent) => {
      if (key !== this.key && key !== null) return; // すべてを消したときは null になる
      this.writing = undefined;
      notify();
    };
    this.watchers.add(notify);
    window.addEventListener("storage", reload); // ほかのタブで変わったときに届く
    return () => {
      this.watchers.delete(notify);
      window.removeEventListener("storage", reload);
    };
  };

  private update(writing: Writing) {
    this.writing = writing;
    this.watchers.forEach((notify) => notify());
  }

  private load() {
    try {
      return { ...parse(window.localStorage.getItem(this.key)), saved: true };
    } catch {
      return { draft: EMPTY_DRAFT, cleared: undefined, saved: false };
    }
  }

  private save(kept: Kept) {
    try {
      window.localStorage.setItem(this.key, JSON.stringify(kept));
      return { ...kept, saved: true };
    } catch {
      return { ...kept, saved: false };
    }
  }
}

/** ブラウザーに残っていたものを読み取る。読めなければ、何も残っていなかったものとする。 */
function parse(text: string | null): Kept {
  try {
    const { draft, cleared } = JSON.parse(text ?? "{}");
    return { draft: toDraft(draft), cleared: cleared ? toDraft(cleared) : undefined };
  } catch {
    return { draft: EMPTY_DRAFT, cleared: undefined };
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
