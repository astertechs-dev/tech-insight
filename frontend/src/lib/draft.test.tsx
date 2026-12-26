import { beforeEach, describe, expect, it, vi } from "vitest";
import { deferred } from "@/test/deferred";
import { ApiError, NO_ANSWER } from "./api/error";
import type { ArticleDetail } from "./api/schema";
import {
  type Base,
  type Draft,
  draftOf,
  DraftStore,
  EMPTY_DRAFT,
  newPostKey,
  toUpdate,
  UNREAD,
} from "./draft";

const DRAFT = {
  title: "題名",
  content: "本文",
  author: "Mori",
  category: "Backend",
  published_at: "2026-01-31T09:00",
};
/** 題名がぶつかっていて、上書きしようとしたら、返事がなかった記事 */
const BASE: Base = {
  article: { ...DRAFT, title: "ほかの人の題名", version: 3 },
  unsettled: [{ field: "title", mine: { start: 0, end: 1 }, theirs: { start: 0, end: 1 } }],
  sent: DRAFT,
};
const POST = {
  key: "8e03978e-40d5-43e8-bc93-6894a57f9324",
  sent: [DRAFT, { ...DRAFT, published_at: undefined }],
};
const REFUSED = { type: "/problems/invalid-input", title: "だめです", detail: "", errors: [] };

beforeEach(() => localStorage.clear());

/** 一部だけを書いた記事 */
const written = (draft: Partial<Draft>) => ({ draft: { ...EMPTY_DRAFT, ...draft } });

/** 画面を開き直したときに、読めるもの */
const reopened = () => new DraftStore("new").read();

/** ほかのタブで変わったときに、ブラウザーが送る知らせ */
const notifyFromOtherTab = (key: string | null = "draft:new") =>
  window.dispatchEvent(new StorageEvent("storage", { key }));

/** 書きかけの記事と、それを見ている画面 */
function open(draft: Partial<Draft> = DRAFT, refresh?: () => Promise<void>) {
  const store = new DraftStore("new", refresh);
  store.write(written(draft));
  const notify = vi.fn();
  const leave = store.watch(notify);
  notify.mockClear(); // 映せるようになった知らせは、数えない
  return { store, notify, leave };
}

describe("書きかけを残す", () => {
  it("次に開いたときに、続きから書ける", () => {
    const store = new DraftStore("new");
    expect(store.read()).toEqual(UNREAD);

    store.write({ draft: DRAFT, base: BASE });
    expect(reopened()).toEqual({ ...UNREAD, written: { draft: DRAFT, base: BASE } });
    expect(new DraftStore("7").read().written).toBeUndefined(); // ほかの記事とは、混ざらない

    store.write(undefined);
    expect(reopened().written).toBeUndefined();
    expect(localStorage).toHaveLength(0);
  });

  it("ほかのタブで変わったら知らせ、新しいものを読む", async () => {
    const { store, notify, leave } = open({ title: "古い題名" });

    new DraftStore("new").write(written({ title: "新しい題名" }));
    notifyFromOtherTab();
    expect(notify).toHaveBeenCalledTimes(1);
    expect(store.read().written).toEqual(written({ title: "新しい題名" }));

    notifyFromOtherTab("ほかのもの");
    expect(notify).toHaveBeenCalledTimes(1);

    localStorage.clear();
    notifyFromOtherTab(null);
    await vi.waitFor(() => expect(notify).toHaveBeenCalledTimes(2));
    expect(store.read().written).toBeUndefined();

    leave();
    store.write(written({ title: "題名" }));
    expect(notify).toHaveBeenCalledTimes(2);
  });

  it("ほかのタブで書いたものがなくなったら、もとの記事を受け取り直すまで、そのまま見せておく", async () => {
    const received = deferred<void>();
    const refresh = vi.fn(() => received.promise);
    const { store } = open(DRAFT, refresh);

    new DraftStore("new").write(written({ title: "書き直した題名" }));
    notifyFromOtherTab();
    expect(refresh).not.toHaveBeenCalled();

    localStorage.clear();
    notifyFromOtherTab();
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(store.read().written).toEqual(written({ title: "書き直した題名" }));

    received.resolve();
    await vi.waitFor(() => expect(store.read().written).toBeUndefined());
  });

  it("ほかのタブで書き換えたら、この画面で断られた理由は、もう伝えない", async () => {
    const { store } = open();
    await store.publish(DRAFT, () => Promise.reject(new ApiError(REFUSED)));
    expect(store.read().refusal).toBeDefined();

    new DraftStore("new").write(written({ author: "Mori" })); // ほかのタブで公開すると、著者だけが残る
    notifyFromOtherTab();
    expect(store.read()).toMatchObject({
      written: written({ author: "Mori" }),
      refusal: undefined,
    });
  });

  it("書く画面の外から様子を見ても、映す画面があるとは答えない", () => {
    const store = new DraftStore("new");
    const notify = vi.fn();
    const stop = store.peek(notify);

    store.write(written({ title: "題名" }));
    expect(notify).toHaveBeenCalledOnce();
    expect(store.read().watched).toBe(false);

    stop();
    store.write(undefined);
    expect(notify).toHaveBeenCalledOnce();
  });

  it("画面が、変わったことを受け取れるようになるまでは、映す画面がないと答える", () => {
    const store = new DraftStore("new");
    const before = store.read();
    expect(before.watched).toBe(false);

    const notify = vi.fn();
    const [leave, leaveOther] = [store.watch(notify), store.watch(vi.fn())];
    expect(notify).toHaveBeenCalled();
    expect(store.read()).toEqual({ ...before, watched: true });
    leave();
    expect(store.read().watched).toBe(true);
    leaveOther();
    expect(store.read().watched).toBe(false);
  });

  it("消しても、置き換えても、次に何かを書くまでは、開き直しても元に戻せる", () => {
    const { store } = open();
    store.replace();
    expect(reopened()).toEqual({ ...UNREAD, replaced: { draft: DRAFT } });

    store.write(store.read().replaced);
    expect(reopened()).toEqual({ ...UNREAD, written: { draft: DRAFT } });

    store.replace(written({ title: "置き換えた題名" }));
    expect(reopened()).toMatchObject({
      written: written({ title: "置き換えた題名" }),
      replaced: { draft: DRAFT },
    });

    // 続けて置き換えても、書いたものを失わない
    store.replace(written({ title: "もう一度置き換えた題名" }));
    store.replace();
    expect(reopened()).toEqual({ ...UNREAD, replaced: { draft: DRAFT } });

    new DraftStore("new").write(written({ title: "ほかのタブで書いた題名" }));
    notifyFromOtherTab();
    expect(store.read().replaced).toBeUndefined();
  });

  it("残せないときは、そう答え、書いたものは持っておく", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("いっぱい", "QuotaExceededError");
    });
    const { store } = open({ title: "題名" });

    expect(store.read()).toMatchObject({ written: written({ title: "題名" }), saved: false });
  });

  it("読むことも許されていなければ、何も書いていないところから始める", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("だめ", "SecurityError");
    });

    expect(reopened()).toEqual({ ...UNREAD, saved: false });
  });

  it.each(["{", "null", "[]", '"文字"', '{"written":null}', '{"written":"文字","replaced":{}}'])(
    "残っていたものが %s なら、何も書いていないところから始める",
    (kept) => {
      localStorage.setItem("draft:new", kept);

      expect(reopened()).toEqual(UNREAD);
    },
  );

  it("残っていた項目のうち、文字ではないものと、知らないものは捨てる", () => {
    const known = { base: BASE, post: POST };
    const kept = { draft: { ...DRAFT, content: null, category: 3, slug: "x" }, ...known };
    localStorage.setItem("draft:new", JSON.stringify({ written: kept, replaced: kept }));

    const read = { draft: { ...DRAFT, content: "", category: "" }, ...known };
    expect(reopened()).toEqual({ ...UNREAD, written: read, replaced: read });
  });

  const [place] = BASE.unsettled;
  it.each([
    null,
    { version: 3, draft: DRAFT },
    { ...BASE, article: { ...BASE.article, version: "3" } },
    { ...BASE, article: { ...BASE.article, title: undefined } },
    { ...BASE, unsettled: undefined },
    { ...BASE, unsettled: [null] },
    { ...BASE, unsettled: [{ ...place, field: "slug" }] },
    { ...BASE, unsettled: [{ ...place, mine: undefined }] },
    { ...BASE, unsettled: [{ ...place, theirs: { start: 0, end: "1" } }] },
    { ...BASE, sent: null },
    { ...BASE, sent: { ...DRAFT, content: undefined } },
  ])("もとにした記事に欠けたところがあれば、使わない: %j", (base) => {
    localStorage.setItem("draft:new", JSON.stringify({ written: { draft: DRAFT, base } }));

    expect(reopened().written).toEqual({ draft: DRAFT, base: undefined });
  });

  it.each([null, "8e03978e", { ...POST, key: 1 }, { key: POST.key }])(
    "投稿の番号と内容がそろっていなければ、使わない: %j",
    (post) => {
      localStorage.setItem("draft:new", JSON.stringify({ written: { draft: DRAFT, post } }));

      expect(reopened().written).toEqual({ draft: DRAFT, post: undefined });
    },
  );
});

describe("公開する", () => {
  it("返事を待つ間は、続けて送らず、書き換えもしない", async () => {
    const { store } = open();
    const answer = deferred<number>();
    const send = vi.fn(() => answer.promise);

    const publishing = store.publish(DRAFT, send);
    void store.publish(DRAFT, send);
    store.write(written({ title: "別の題名" }));
    store.replace();
    expect(send).toHaveBeenCalledTimes(1);
    expect(store.read()).toMatchObject({ written: { draft: DRAFT }, sending: true });

    answer.reject(new ApiError(REFUSED));
    expect(await publishing).toBe(false);
    expect(store.read()).toMatchObject({ sending: false, refusal: { sent: DRAFT } });
    void store.publish(DRAFT, send);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("公開した記事は消し、次の書きかけを残す。画面に出ているものは、画面を移るまで変えない", async () => {
    const { store, leave } = open();
    const send = vi.fn(async () => 7);
    expect(await store.publish(DRAFT, send, written({ author: "Mori" }))).toBe(true);
    expect(reopened().written).toEqual(written({ author: "Mori" }));
    expect(store.read()).toMatchObject({
      written: { draft: DRAFT },
      sending: true,
      published: 7,
    });
    void store.publish(DRAFT, send);
    expect(send).toHaveBeenCalledTimes(1);

    leave();
    expect(store.read()).toEqual(reopened());
  });

  it("公開する前に、書いた人に決めてもらうことがあれば、答えたものから続きを書けるようにする", async () => {
    const { store } = open();
    await store.publish(DRAFT, () => Promise.reject(new ApiError(REFUSED)));
    store.replace(written({ title: "置き換えた題名" }));

    const kept = written({ title: "決めてもらう題名" });
    expect(await store.publish(DRAFT, async () => kept)).toBe(false);
    expect(reopened()).toEqual({ ...UNREAD, written: kept, replaced: { draft: DRAFT } });
    expect(store.read()).toEqual({ ...reopened(), watched: true });
  });

  it.each([
    ["断られたら、置き換える前のものにも戻せる", REFUSED, { draft: DRAFT }],
    ["返事がなければ、置き換える前のものには戻せない", NO_ANSWER, undefined],
  ])("直してから送ったものを残す。%s", async (_, reason, replaced) => {
    const { store } = open();
    store.replace(written({ title: "置き換えた題名" }));
    const merged = { draft: { ...DRAFT, content: "合わせた本文" }, base: BASE };
    await store.publish(DRAFT, async (revise) => {
      revise(merged);
      throw new ApiError(reason);
    });

    expect(store.read().refusal?.sent).toEqual(merged.draft);
    expect(reopened()).toEqual({ ...UNREAD, written: merged, replaced });
  });

  it("新しい記事なら、返事がなくても、消したものを元に戻せる", async () => {
    const { store } = open();
    store.replace();
    await store.publish(EMPTY_DRAFT, async (revise) => {
      revise({ draft: EMPTY_DRAFT, post: POST });
      throw new ApiError(NO_ANSWER);
    });

    expect(reopened().replaced).toEqual({ draft: DRAFT });
  });

  it("送る前に直したものは、返事を待つ間に閉じても残る。置き換える前のものにも戻せる", () => {
    const { store } = open();
    store.replace(written({ title: "置き換えた題名" }));
    const sent = { draft: DRAFT, post: POST };
    void store.publish(DRAFT, (revise) => {
      revise(sent);
      return new Promise(() => {});
    });

    expect(reopened()).toEqual({ ...UNREAD, written: sent, replaced: { draft: DRAFT } });
  });

  it("返事が届く前に画面を移っていたら、すぐに次の記事を書ける", async () => {
    const { store, leave } = open();
    leave();
    await store.publish(DRAFT, async () => 7);

    expect(store.read()).toEqual(UNREAD);
  });

  it.each<[string, Parameters<DraftStore["publish"]>[1]]>([
    ["公開しても", async () => 7],
    ["公開しなくても", async () => written({ title: "決めてもらう題名" })],
    [
      "直したものを断られても",
      async (revise) => {
        revise(written({ title: "直した題名" }));
        throw new ApiError(REFUSED);
      },
    ],
  ])("返事を待つ間に、ほかのタブで書いたものは、%s消さない", async (_, send) => {
    const { store } = open();
    await store.publish(DRAFT, async (revise) => {
      new DraftStore("new").write(written({ title: "次の題名" }));
      notifyFromOtherTab();
      return send(revise);
    });

    expect(reopened().written).toEqual(written({ title: "次の題名" }));
    expect(store.read().written).toEqual(written({ title: "次の題名" }));
  });

  it("空きがなくて残せなかった記事を公開したら、前に残せた古いものも消す", async () => {
    const { store } = open({ title: "古い題名" });
    vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new DOMException("いっぱい", "QuotaExceededError");
    });
    store.write(written({ title: "新しい題名" }));
    expect(reopened().written).toEqual(written({ title: "古い題名" }));

    await store.publish(DRAFT, async () => 7);
    expect(reopened().written).toBeUndefined();
  });

  it("断られた理由は、画面を移っても覚えておき、すべて消すと忘れる", async () => {
    const { store, leave } = open();
    leave();
    await store.publish(DRAFT, () => Promise.reject(new ApiError(REFUSED)));
    store.watch(vi.fn());
    expect(store.read()).toMatchObject({ written: { draft: DRAFT }, refusal: { reason: REFUSED } });

    store.replace();
    expect(store.read().refusal).toBeUndefined();
  });
});

describe("newPostKey", () => {
  it("呼ぶたびに、違う UUID を作る", () => {
    const [one, other] = [newPostKey(), newPostKey()];

    expect(one).toMatch(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
    expect(other).not.toBe(one);
  });
});

/** 欄に入れると、本文の改行の形と、日時の秒が失われる内容 */
const SAVED = {
  ...DRAFT,
  content: "1 行目\r\n2 行目\r3 行目\n",
  published_at: "2026-01-31T00:00:30.5Z",
  version: 3,
};
const ARTICLE: ArticleDetail = {
  ...SAVED,
  id: 7,
  created_at: "2026-02-01T00:00:00Z",
  updated_at: "2026-02-01T00:00:00Z",
};

describe("draftOf", () => {
  it("改行の形と日時を、欄に入れたときの形にそろえる", () => {
    expect(draftOf(ARTICLE)).toEqual({ ...DRAFT, content: "1 行目\n2 行目\n3 行目\n" });
  });
});

describe("toUpdate", () => {
  const base = { article: ARTICLE, unsettled: [] };

  it("変えていない項目は、欄に入れて失われたものも、元のまま送る", () => {
    expect(toUpdate({ ...draftOf(ARTICLE), title: "新しい題名" }, base)).toEqual({
      ...SAVED,
      title: "新しい題名",
    });
  });

  it("変えた項目は、書いたまま送る", () => {
    const changes = { content: " 1 行目\n", published_at: "2026-02-01T10:00" };

    expect(toUpdate({ ...draftOf(ARTICLE), ...changes }, base)).toEqual({
      ...SAVED,
      ...changes,
    });
  });

  it("変えたところがなければ、送るものはない。API が取り除く空白は、数えない", () => {
    const { title, author, category } = SAVED;
    const spaces = { title: `${title} `, author: `　${author}`, category: ` ${category}\n` };

    expect(toUpdate(draftOf(ARTICLE), base)).toBeUndefined();
    expect(toUpdate({ ...draftOf(ARTICLE), ...spaces }, base)).toBeUndefined();
  });

  it("ブラウザーだけが空白とみなす文字が記事にあっても、変えたとはみなさない", () => {
    const article = { ...ARTICLE, title: "\uFEFF題名" }; // API は、U+FEFF を取り除かない

    expect(toUpdate(draftOf(article), { article, unsettled: [] })).toBeUndefined();
  });

  it("前に送ったものに返事がなければ、すべて書き戻していても、元のまま送る", () => {
    expect(toUpdate(draftOf(ARTICLE), { ...base, sent: DRAFT })).toEqual(SAVED);
  });
});
