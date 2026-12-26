import { type ApiError, isUnanswered, type Reason } from "./api/error";
import type { ArticleInput, ArticleUpdate } from "./api/schema";
import { forDateField } from "./article";
import type { Lines } from "./lines";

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

export const FIELDS = Object.keys(EMPTY_DRAFT) as (keyof Draft)[];

/** 書いたもの */
export type Written = {
  draft: Draft;
  /** 公開した記事を編集しているなら、もとにした記事 */
  base?: Base;
  /** 新しい記事として送り、公開できたか分からないままのもの */
  post?: Post;
};

/** 新しい記事の投稿。番号も内容も同じものを送り直せば、記事は 1 件しかできない */
export type Post = {
  key: string;
  /** 返事のない内容。書き直してからも送っていれば、2 つ以上ある */
  sent: Draft[];
};

/** もとにした記事 */
export type Base = {
  article: ArticleUpdate;
  /** ほかの人が同じところを違うように直していて、まだどちらにするかを選んでいないところ */
  unsettled: Place[];
  /** この記事に送ったが、返事がなかったもの。保存できたかは、分からない。このとき `unsettled` は空 */
  sent?: Draft;
};

/** ぶつかったところ。書いたものの `mine` の行が、記事の `theirs` の行に当たる */
export type Place = { field: keyof Draft; mine: Lines; theirs: Lines };

/** ブラウザーに残すもの。書いたものがなければ、何も残さない */
type Kept = {
  written?: Written;
  /** 消すか、置き換える前のもの。次に何かを書くまでは、元に戻せる */
  replaced?: Written;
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
export const UNREAD: Writing = { saved: true, sending: false, watched: false };

/**
 * 書いている記事を、ブラウザーに残し、API に送る。閉じても、再読み込みしても、続きから書ける。
 *
 * 2 つのタブで開くと、どちらにも同じものが見える。別々に書いて、後から残したほうが先のものを消すことはない。
 */
export class DraftStore {
  private readonly key: string;
  private readonly refresh: () => Promise<void>;
  private readonly watchers = new Set<() => void>();
  private readonly onlookers = new Set<() => void>();
  private writing?: Writing;

  /**
   * @param name どの記事の書きかけか
   * @param refresh もとの記事を受け取り直す。ほかのタブで、書いたものがなくなったときに呼ぶ
   */
  constructor(name: string, refresh = async () => {}) {
    this.key = `draft:${name}`;
    this.refresh = refresh;
  }

  read = (): Writing => {
    if (!this.writing) {
      this.writing = { ...UNREAD, ...this.load() };
      window.addEventListener("storage", async ({ key }) => {
        // ほかのタブで変わったときに届く。すべてを消したときは null になる
        if (key !== this.key && key !== null) return;
        // ほかのタブで保存したのなら、受け取ってある記事は古い。前の内容に戻って見えないように、先に受け取り直す
        if (this.read().written && !this.load().written) await this.refresh();
        this.update({ ...this.load(), refusal: undefined });
      });
    }
    return this.writing;
  };

  /** 様子が変わるたびに `notify` を呼ぶ。答えた関数を呼ぶと、やめる。 */
  watch = (notify: () => void) => {
    this.watchers.add(notify);
    this.update({ watched: true });
    return () => {
      this.watchers.delete(notify);
      this.update({ watched: this.watchers.size > 0 });
    };
  };

  /** 書く画面の外から、様子が変わるたびに `notify` を呼ぶ。`watch` と違い、映す画面には数えない。 */
  peek = (notify: () => void) => {
    this.onlookers.add(notify);
    return () => void this.onlookers.delete(notify);
  };

  /** 送っている間は、書き換えない。 */
  write(written: Written | undefined) {
    if (this.read().sending) return;
    this.update(this.save({ written, replaced: undefined }));
  }

  /**
   * 書いたものを、消すか、置き換える。次に何かを書くまでは、`replaced` を書き込むと、元に戻せる。
   * 続けて置き換えたときは、はじめに置き換える前まで戻す。
   */
  replace(written?: Written) {
    const { written: before, replaced = before, sending } = this.read();
    if (sending) return;
    this.update({ ...this.save({ written, replaced }), refusal: undefined });
  }

  /**
   * 書いたものを公開し、公開できたかを答える。公開した記事が開くまでは、続けて呼んでも送らない。
   *
   * @param sent 公開する内容。断られたら、どの項目を直せばよいのかを示すために、理由と一緒に覚えておく
   * @param send API に送り、公開した記事の番号を答える。断られたら `ApiError` を投げる。
   *   書いた人に決めてもらうことがあって、公開しなかったら、続きを書けるように残すものを答える。
   *   書いたものを直してから送るときは、その前に `revise` で伝える。待つ間に閉じても、断られても、直したものを残す
   * @param next 公開したら、代わりに残すもの
   */
  async publish(
    sent: Draft,
    send: (revise: (written: Written) => void) => Promise<number | Written>,
    next?: Written,
  ): Promise<boolean> {
    if (this.read().sending) return false;
    const { replaced } = this.read();
    let before = JSON.stringify(this.load());
    // 返事を待つ間に、ほかのタブで続きを書き始めていたら、消さない
    const save = (kept: Kept) => {
      if (JSON.stringify(this.load()) !== before) return this.load();
      const saved = this.save(kept);
      before = JSON.stringify(this.load());
      return saved;
    };
    let revised: Written | undefined;
    this.update({ sending: true });
    try {
      const answer = await send((written) => {
        revised = written;
        save({ written, replaced });
      });
      if (typeof answer !== "number") {
        const kept = save({ written: answer, replaced });
        this.update({ ...kept, sending: false, refusal: undefined });
        return false;
      }
      save({ written: next });
      this.update({ published: answer });
      return true;
    } catch (error) {
      // 保存の返事がなければ、前の内容には戻せないようにする。戻すと、何を送ったのかが分からなくなる
      const unsure = revised?.base?.sent && isUnanswered(error as ApiError);
      const kept = revised && save({ written: revised, replaced: unsure ? undefined : replaced });
      const refusal = { sent: revised?.draft ?? sent, reason: (error as ApiError).reason };
      this.update({ ...kept, sending: false, refusal });
      return false;
    }
  }

  private update(changes: Partial<Writing>) {
    this.writing = { ...this.read(), ...changes };
    [...this.watchers, ...this.onlookers].forEach((notify) => notify());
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
      return { ...NOTHING, saved: false };
    }
  }

  private save(kept: Kept) {
    try {
      if (kept.written || kept.replaced) {
        window.localStorage.setItem(this.key, JSON.stringify(kept));
      } else {
        window.localStorage.removeItem(this.key);
      }
      return { ...kept, saved: true };
    } catch {
      return { ...kept, saved: false };
    }
  }
}

const NOTHING: Kept = { written: undefined, replaced: undefined };

/** ブラウザーに残っていたものを読み取る。読めなければ、何も残っていなかったものとする。 */
function parse(text: string | null): Kept {
  try {
    const { written, replaced } = JSON.parse(text ?? "{}");
    return { written: toWritten(written), replaced: toWritten(replaced) };
  } catch {
    return NOTHING;
  }
}

/** 残っていたもの。壊れていることがあるので、中身は確かめるまで分からない */
type Stored<T> = { [part in keyof T]?: unknown } | null | undefined;

function toWritten(value: Stored<Written>): Written | undefined {
  if (!value?.draft) return undefined;
  const base = value.base as Stored<Base>;
  const post = value.post as Stored<Post>;
  return {
    draft: toDraft(value.draft),
    base: isBase(base) ? base : undefined,
    post:
      typeof post?.key === "string" && Array.isArray(post.sent)
        ? { key: post.key, sent: post.sent.map(toDraft) }
        : undefined,
  };
}

/** 知らない項目や、文字ではない値は、書かれていないものとする。 */
function toDraft(value: unknown): Draft {
  const written = Object.entries(value ?? {}).filter(
    ([field, text]) => field in EMPTY_DRAFT && typeof text === "string",
  );
  return { ...EMPTY_DRAFT, ...Object.fromEntries(written) };
}

/** 欠けたところがあると、ほかの人の変更を消しかねないので、すべてそろっているときだけ使う。 */
function isBase(base: Stored<Base>): base is Base {
  const article = base?.article as Stored<ArticleUpdate>;
  const unsettled = base?.unsettled;
  return (
    typeof article?.version === "number" &&
    hasFields(article) &&
    (base?.sent === undefined || hasFields(base.sent as Stored<Draft>)) &&
    Array.isArray(unsettled) &&
    unsettled.every(
      (place: Stored<Place>) =>
        FIELDS.some((field) => field === place?.field) &&
        isLines(place?.mine as Stored<Lines>) &&
        isLines(place?.theirs as Stored<Lines>),
    )
  );
}

const hasFields = (draft: Stored<Draft>) =>
  FIELDS.every((field) => typeof draft?.[field] === "string");

const isLines = (lines: Stored<Lines>) =>
  Number.isInteger(lines?.start) && Number.isInteger(lines?.end);

/** API が受け取る値。本文のほかは、API が前後の空白を取り除く。 */
export function received(field: keyof Draft, value: string | undefined): string | undefined {
  return field === "content" ? value : value?.trim();
}

/** 新しい記事を書き始めているか。著者には、前に公開したときの名前が、はじめから入っている。 */
export function isStarted({ title, content, category, published_at }: Draft): boolean {
  return Boolean(title || content || category || published_at);
}

/** 公開した記事から、変えたところがあるか。前後に付けた空白のように、保存しても残らない違いは、数えない。 */
export function isChanged(draft: Draft, article: ArticleUpdate): boolean {
  return toUpdate(draft, { article, unsettled: [] }) !== undefined;
}

/** 新しい投稿に付ける番号を作る。 */
export function newPostKey(): string {
  // `crypto.randomUUID` は、HTTPS か localhost で開いたときにしか使えない
  const digits = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return digits.replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-");
}

/** 公開した記事を、欄に入れる形にする。 */
export function draftOf(article: Required<ArticleInput>): Draft {
  const { title, content, author, category, published_at } = article;
  return {
    title,
    content: content.replace(/\r\n?/g, "\n"), // 欄に入れると、ブラウザーが改行をこの形にそろえる
    author,
    category,
    published_at: forDateField(new Date(published_at)),
  };
}

/**
 * 編集した記事を、API に送る形にする。変えたところがなければ、`undefined` を答える。
 *
 * 前に送ったものに返事がなければ、もう保存されているかもしれない。すべて書き戻したことも伝わるように、
 * 変えたところがなくても送る。
 */
export function toUpdate(draft: Draft, { article, sent }: Base): ArticleUpdate | undefined {
  const { title, content, author, category, published_at, version } = article;
  // 欄に入れると、日時の秒や、改行の形が失われる。変えていない項目は、記事のものをそのまま送る
  const before = draftOf(article);
  const valueOf = (from: Draft, field: keyof Draft) => received(field, from[field]);
  const changed = FIELDS.filter((field) => valueOf(draft, field) !== valueOf(before, field));
  if (!changed.length && !sent) return undefined;
  return {
    ...{ title, content, author, category, published_at },
    ...Object.fromEntries(changed.map((field) => [field, valueOf(draft, field)])),
    version,
  };
}

/** どの項目も、同じ内容か。 */
export function isSame(one: Draft, other: Draft): boolean {
  return FIELDS.every((field) => one[field] === other[field]);
}
