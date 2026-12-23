import { beforeEach, describe, expect, it, vi } from "vitest";
import { DraftStore, EMPTY_DRAFT, toInput } from "./draft";

const WRITTEN = {
  title: "題名",
  content: "本文",
  author: "Mori",
  category: "Backend",
  published_at: "2026-01-31T09:00",
};

beforeEach(() => localStorage.clear());

/** ほかのタブで変わったときに、ブラウザーが送る知らせ */
const notifyFromOtherTab = (key: string | null) =>
  window.dispatchEvent(new StorageEvent("storage", { key }));

describe("DraftStore", () => {
  it("書いたものを残し、次に開いたときに続きから書ける", () => {
    const store = new DraftStore("new");
    expect(store.read()).toEqual({ draft: EMPTY_DRAFT, saved: true });

    for (const [field, value] of Object.entries(WRITTEN)) store.write({ [field]: value });

    expect(new DraftStore("new").read()).toEqual({ draft: WRITTEN, saved: true });
    expect(new DraftStore("7").read().draft).toEqual(EMPTY_DRAFT); // ほかの記事とは、混ざらない
  });

  it("公開した記事は、著者だけを残して消す。画面に出ているものは変えない", () => {
    const store = new DraftStore("new");
    const notify = vi.fn();
    store.write(WRITTEN);
    store.watch(notify);

    store.finish();

    expect(new DraftStore("new").read().draft).toEqual({ ...EMPTY_DRAFT, author: "Mori" });
    expect(store.read().draft).toEqual(WRITTEN);
    expect(notify).not.toHaveBeenCalled();
  });

  it("ほかのタブで変わったら知らせ、新しいものを読む", () => {
    const [store, other] = [new DraftStore("new"), new DraftStore("new")];
    const notify = vi.fn();
    const stop = store.watch(notify);
    store.write({ title: "古い題名" });
    expect(notify).toHaveBeenCalledTimes(1);

    other.write({ title: "新しい題名" });
    notifyFromOtherTab("draft:new");
    expect(notify).toHaveBeenCalledTimes(2);
    expect(store.read().draft.title).toBe("新しい題名");

    notifyFromOtherTab("ほかのもの");
    expect(notify).toHaveBeenCalledTimes(2);

    localStorage.clear();
    notifyFromOtherTab(null);
    expect(store.read().draft).toEqual(EMPTY_DRAFT);

    stop();
    notifyFromOtherTab("draft:new");
    store.write({ title: "題名" });
    expect(notify).toHaveBeenCalledTimes(3);
  });

  it("すべて消しても、次に何かを書くまでは、開き直しても元に戻せる", () => {
    const store = new DraftStore("new");
    store.write(WRITTEN);
    store.clear();
    expect(new DraftStore("new").read()).toMatchObject({ draft: EMPTY_DRAFT, cleared: WRITTEN });

    store.watch(vi.fn());
    new DraftStore("new").write({ title: "ほかのタブで書いた題名" });
    notifyFromOtherTab("draft:new");
    expect(store.read().cleared).toBeUndefined();
  });

  it("残せないときは、そう答え、書いたものは持っておく", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("いっぱい", "QuotaExceededError");
    });
    const store = new DraftStore("new");

    store.write({ title: "題名" });

    expect(store.read()).toEqual({ draft: { ...EMPTY_DRAFT, title: "題名" }, saved: false });
  });

  it("読むことも許されていなければ、何も書いていないところから始める", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("だめ", "SecurityError");
    });

    expect(new DraftStore("new").read()).toEqual({ draft: EMPTY_DRAFT, saved: false });
  });
});

describe("残っていたものが壊れているとき", () => {
  it.each(["{", "null", "[]", '"文字"', '{"draft":null}', '{"draft":"文字","cleared":null}'])(
    "%s なら、何も書いていないところから始める",
    (kept) => {
      localStorage.setItem("draft:new", kept);

      expect(new DraftStore("new").read()).toEqual({ draft: EMPTY_DRAFT, saved: true });
    },
  );

  it("文字ではない項目と、知らない項目は捨てる", () => {
    const kept = { ...WRITTEN, content: null, category: 3, slug: "x" };
    localStorage.setItem("draft:new", JSON.stringify({ draft: kept, cleared: kept }));

    const { draft, cleared } = new DraftStore("new").read();
    expect(draft).toEqual({ ...WRITTEN, content: "", category: "" });
    expect(cleared).toEqual(draft);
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
