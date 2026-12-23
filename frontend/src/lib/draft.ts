import type { ApiError, Reason } from "./api/error";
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

/** 送ったものと、断られた理由 */
export type Refusal = { sent: Draft; reason: Reason };

/** 書いている記事の、今の様子 */
export type Writing = Kept & {
  /** ブラウザーに残せたか。残さない設定になっているか、空きがなければ、残せない */
  saved: boolean;
  /** 送ってから、断られるか、公開した記事が開くまで */
  sending: boolean;
  refusal?: Refusal;
  /** 公開した記事の番号 */
  published?: number;
  /** 書いたものを映す画面があるか。画面が開いても、映せるようになるまでには、わずかな間がある */
  watched: boolean;
};

/** ブラウザーに残しておいたものを読むまでの様子 */
export const UNREAD: Writing = {
  draft: EMPTY_DRAFT,
  cleared: undefined,
  saved: true,
  sending: false,
  watched: false,
};

/**
 * 書いている記事を、ブラウザーに残し、API に送る。閉じても、再読み込みしても、続きから書ける。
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

  read = (): Writing => {
    if (!this.writing) {
      this.writing = { ...UNREAD, ...this.load() };
      window.addEventListener("storage", ({ key }) => {
        // ほかのタブで変わったときに届く。すべてを消したときは null になる
        if (key === this.key || key === null) this.update(this.load());
      });
    }
    return this.writing;
  };

  /** 様子が変わるたびに `notify` を呼ぶ。答えた関数を呼ぶと、やめる。 */
  watch = (notify: () => void) => {
    this.watchers.add(notify);
    this.writing = { ...this.read(), watched: true };
    return () => {
      this.watchers.delete(notify);
      this.writing = { ...this.read(), watched: this.watchers.size > 0 };
      this.startOver();
    };
  };

  /** 送っている間は、書き換えない。 */
  write(changes: Partial<Draft>) {
    const { draft, sending } = this.read();
    if (sending) return;
    this.update(this.save({ draft: { ...draft, ...changes }, cleared: undefined }));
  }

  /** すべて消す。`cleared` を書き込むと、元に戻せる。 */
  clear() {
    const { draft, sending } = this.read();
    if (sending) return;
    this.update({ ...this.save({ draft: EMPTY_DRAFT, cleared: draft }), refusal: undefined });
  }

  /**
   * 書いたものを公開する。公開した記事が開くまでは、続けて呼んでも送らない。
   *
   * @param send API に送り、公開した記事の番号を答える。断られたら `ApiError` を投げる
   */
  async publish(send: (draft: Draft) => Promise<number>) {
    const { draft: sent, sending } = this.read();
    if (sending) return;
    const kept = JSON.stringify(this.load());
    this.update({ sending: true });
    try {
      const published = await send(sent);
      // 続けて書く人のために、著者だけを残して消す。
      // 返事を待つ間に、ほかのタブで次の記事を書き始めていたら、消さない
      if (JSON.stringify(this.load()) === kept) {
        this.save({ draft: { ...EMPTY_DRAFT, author: sent.author }, cleared: undefined });
      }
      this.update({ published });
    } catch (error) {
      this.update({ sending: false, refusal: { sent, reason: (error as ApiError).reason } });
    }
  }

  private update(changes: Partial<Writing>) {
    this.writing = { ...this.read(), ...changes };
    this.watchers.forEach((notify) => notify());
    this.startOver();
  }

  /** 公開した記事へ移り終えたら、次の記事を書けるようにする。それまでは、空になった欄を見せない。 */
  private startOver() {
    if (this.writing?.published && !this.writing.watched) {
      this.writing = { ...UNREAD, ...this.load() };
    }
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
