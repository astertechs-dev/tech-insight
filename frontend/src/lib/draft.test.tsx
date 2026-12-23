import { beforeEach, describe, expect, it, vi } from "vitest";
import { deferred } from "@/test/deferred";
import { ApiError } from "./api/error";
import { DraftStore, EMPTY_DRAFT, toInput, UNREAD } from "./draft";

const WRITTEN = {
  title: "題名",
  content: "本文",
  author: "Mori",
  category: "Backend",
  published_at: "2026-01-31T09:00",
};
const REFUSED = { type: "/problems/invalid-input", title: "だめです", detail: "", errors: [] };

beforeEach(() => localStorage.clear());

/** 画面を開き直したときに、読めるもの */
const reopened = () => new DraftStore("new").read();

/** ほかのタブで変わったときに、ブラウザーが送る知らせ */
const notifyFromOtherTab = (key: string | null = "draft:new") =>
  window.dispatchEvent(new StorageEvent("storage", { key }));

/** 書きかけの記事と、それを見ている画面 */
function open(draft: Partial<typeof WRITTEN> = WRITTEN) {
  const store = new DraftStore("new");
  store.write(draft);
  const notify = vi.fn();
  const leave = store.watch(notify);
  notify.mockClear(); // 映せるようになった知らせは、数えない
  return { store, notify, leave };
}

describe("書きかけを残す", () => {
  it("次に開いたときに、続きから書ける", () => {
    const store = new DraftStore("new");
    expect(store.read()).toEqual(UNREAD);

    for (const [field, value] of Object.entries(WRITTEN)) store.write({ [field]: value });

    expect(reopened()).toEqual({ ...UNREAD, draft: WRITTEN });
    expect(new DraftStore("7").read().draft).toEqual(EMPTY_DRAFT); // ほかの記事とは、混ざらない
  });

  it("ほかのタブで変わったら知らせ、新しいものを読む", () => {
    const { store, notify, leave } = open({ title: "古い題名" });

    new DraftStore("new").write({ title: "新しい題名" });
    notifyFromOtherTab();
    expect(notify).toHaveBeenCalledTimes(1);
    expect(store.read().draft.title).toBe("新しい題名");

    notifyFromOtherTab("ほかのもの");
    expect(notify).toHaveBeenCalledTimes(1);

    localStorage.clear();
    notifyFromOtherTab(null);
    expect(notify).toHaveBeenCalledTimes(2);
    expect(store.read().draft).toEqual(EMPTY_DRAFT);

    leave();
    store.write({ title: "題名" });
    expect(notify).toHaveBeenCalledTimes(2);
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

  it("すべて消しても、次に何かを書くまでは、開き直しても元に戻せる", () => {
    const { store } = open();
    store.clear();
    expect(reopened()).toMatchObject({ draft: EMPTY_DRAFT, cleared: WRITTEN });

    new DraftStore("new").write({ title: "ほかのタブで書いた題名" });
    notifyFromOtherTab();
    expect(store.read().cleared).toBeUndefined();
  });

  it("残せないときは、そう答え、書いたものは持っておく", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("いっぱい", "QuotaExceededError");
    });
    const { store } = open({ title: "題名" });

    expect(store.read()).toMatchObject({ draft: { title: "題名" }, saved: false });
  });

  it("読むことも許されていなければ、何も書いていないところから始める", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("だめ", "SecurityError");
    });

    expect(reopened()).toMatchObject({ draft: EMPTY_DRAFT, saved: false });
  });

  it.each(["{", "null", "[]", '"文字"', '{"draft":null}', '{"draft":"文字","cleared":null}'])(
    "残っていたものが %s なら、何も書いていないところから始める",
    (kept) => {
      localStorage.setItem("draft:new", kept);

      expect(reopened()).toEqual(UNREAD);
    },
  );

  it("残っていた項目のうち、文字ではないものと、知らないものは捨てる", () => {
    const kept = { ...WRITTEN, content: null, category: 3, slug: "x" };
    localStorage.setItem("draft:new", JSON.stringify({ draft: kept, cleared: kept }));

    const draft = { ...WRITTEN, content: "", category: "" };
    expect(reopened()).toMatchObject({ draft, cleared: draft });
    expect(reopened().draft).not.toHaveProperty("slug");
  });
});

describe("公開する", () => {
  it("返事を待つ間は、続けて送らず、書き換えもしない", async () => {
    const { store } = open();
    const answer = deferred<number>();
    const send = vi.fn(() => answer.promise);

    const publishing = store.publish(send);
    void store.publish(send);
    store.write({ title: "別の題名" });
    store.clear();
    expect(send).toHaveBeenCalledExactlyOnceWith(WRITTEN);
    expect(store.read()).toMatchObject({ draft: WRITTEN, sending: true });

    answer.reject(new ApiError(REFUSED));
    await publishing;
    expect(store.read()).toMatchObject({ sending: false, refusal: { sent: WRITTEN } });
    void store.publish(send);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("公開した記事は、著者だけを残して消す。画面に出ているものは、画面を移るまで変えない", async () => {
    const { store, leave } = open();
    const send = vi.fn(async () => 7);
    await store.publish(send);
    expect(reopened().draft).toEqual({ ...EMPTY_DRAFT, author: "Mori" });
    expect(store.read()).toMatchObject({ draft: WRITTEN, sending: true, published: 7 });
    void store.publish(send);
    expect(send).toHaveBeenCalledTimes(1);

    leave();
    expect(store.read()).toEqual(reopened());
  });

  it("返事が届く前に画面を移っていたら、すぐに次の記事を書ける", async () => {
    const { store, leave } = open();
    leave();
    await store.publish(async () => 7);

    expect(store.read()).toEqual(reopened());
    expect(store.read()).toMatchObject({ draft: { title: "", author: "Mori" }, sending: false });
  });

  it("返事を待つ間に、ほかのタブで書いた次の記事は、消さない", async () => {
    const { store } = open();
    await store.publish(async () => {
      new DraftStore("new").write({ title: "次の題名" });
      notifyFromOtherTab();
      return 7;
    });

    expect(reopened().draft.title).toBe("次の題名");
  });

  it("空きがなくて残せなかった記事を公開したら、前に残せた古いものも消す", async () => {
    const { store } = open({ title: "古い題名" });
    vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new DOMException("いっぱい", "QuotaExceededError");
    });
    store.write({ title: "新しい題名" });
    expect(reopened().draft.title).toBe("古い題名");

    await store.publish(async () => 7);
    expect(reopened().draft.title).toBe("");
  });

  it("断られた理由は、画面を移っても覚えておき、すべて消すと忘れる", async () => {
    const { store, leave } = open();
    leave();
    await store.publish(() => Promise.reject(new ApiError(REFUSED)));
    store.watch(vi.fn());
    expect(store.read()).toMatchObject({ draft: WRITTEN, refusal: { reason: REFUSED } });

    store.clear();
    expect(store.read().refusal).toBeUndefined();
  });
});

describe("toInput", () => {
  it("選んだ日時は、そのまま送る", () => {
    expect(toInput(WRITTEN)).toEqual(WRITTEN);
  });

  it("日時を選んでいなければ、送るときの日時にする", () => {
    vi.useFakeTimers({ now: new Date("2026-12-24T03:00:00Z") });

    expect(toInput(EMPTY_DRAFT).published_at).toBe("2026-12-24T03:00:00.000Z");

    vi.useRealTimers();
  });
});
