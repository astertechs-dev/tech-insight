import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { articleQuery, articlesQuery, type Listing } from "@/lib/api/queries";
import type { ArticleDetail } from "@/lib/api/schema";
import { parseConditions } from "@/lib/conditions";
import { deferred } from "@/test/deferred";
import { renderInApp } from "@/test/render";
import { DeleteArticle } from "./delete-article";

const ARTICLE: ArticleDetail = {
  id: 5,
  title: "記事 5: 副題",
  content: "本文",
  author: "Sato",
  category: "Backend",
  published_at: "2025-09-20T00:00:00Z",
  created_at: "2025-09-20T00:00:00Z",
  updated_at: "2025-09-20T00:00:00Z",
  version: 3,
};

const LISTING: Listing = {
  kind: "listing",
  conditions: parseConditions({ category: "Backend", page: "2" }),
  facets: { categories: [], authors: [], years: [] },
  items: [],
  total: 0,
  page: 2,
  per_page: 20,
};

const DELETED = () => new Response(null, { status: 204 });
const refused = (status: number, type: string) => () =>
  Response.json(
    { type: `/problems/${type}`, title: `${type} の理由`, detail: "", status, errors: [] },
    { status },
  );
const NOT_FOUND = refused(404, "article-not-found");
const unanswered = () => Promise.reject<Response>(new TypeError("offline"));

/** API に届いた、消してほしいという頼み */
const answer = vi.fn<(url: string) => Response | Promise<Response>>();
/** API に届いた、元に戻してほしいという頼み */
const answerRestore = vi.fn<(url: string) => Response | Promise<Response>>();
/** API に届いた、記事があるかの問い合わせ */
const answerRead = vi.fn<(url: string) => Response | Promise<Response>>();

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  answer.mockImplementation(DELETED);
  answerRestore.mockImplementation(() => Response.json(ARTICLE));
  answerRead.mockImplementation(unanswered);
  vi.stubGlobal("fetch", async ({ url, method }: Request) => {
    const path = url.replace(window.location.origin, "");
    if (method === "PUT") return answerRestore(path);
    if (method === "GET") return answerRead(path);
    expect(method).toBe("DELETE");
    return answer(path);
  });
  window.history.replaceState(null, "", "/articles/5?category=Backend&page=2");
});
afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
});

function open(article = ARTICLE, page = 2) {
  const conditions = parseConditions({ category: "Backend", page: String(page) });
  const reader = (article: ArticleDetail, opened?: number) => (
    <article tabIndex={-1}>
      <DeleteArticle article={article} conditions={{ ...conditions, article: opened }} />
    </article>
  );
  const { client, rerender } = renderInApp(reader(article, article.id));
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  return {
    client,
    user,
    /** 枠を開き、「削除する」を受け付けるようになるまで待つ */
    async ask() {
      await user.click(start());
      act(() => vi.advanceTimersByTime(700));
    },
    receive: (article: ArticleDetail) => rerender(reader(article, article.id)),
    /** 記事を閉じても、一覧の始めの記事として、横に見せたままにする */
    preview() {
      window.history.replaceState(null, "", "/articles?category=Backend&page=2");
      rerender(reader(article));
    },
    leave: () => rerender(null),
  };
}

const button = (name: string) => screen.getByRole("button", { name });
const start = () => button("この記事を削除");
const dialog = () => screen.queryByRole("dialog", { name: "この記事を削除しますか？" });
/** ボタンを押さずに、枠を閉じる */
const shut = () => act(() => (dialog() as HTMLDialogElement).close());
const notice = () => screen.getByRole("region", { name: "お知らせ" });
const place = () => window.location.pathname + window.location.search;

describe("DeleteArticle", () => {
  it("間違えて消しても、お知らせから元に戻せる。戻したら、その記事を、前と同じ一覧と並べて開ける", async () => {
    const waiting = deferred<Response>();
    answerRestore.mockReturnValue(waiting.promise);
    const { client, user, ask, leave } = open();
    await ask();
    await user.click(button("削除する"));
    const undo = await screen.findByRole("button", { name: "元に戻す" });
    leave(); // この部品は、消した記事と一緒になくなる
    const list = articlesQuery(LISTING.conditions).queryKey;
    client.setQueryData(list, LISTING);

    await user.click(undo);
    expect(notice()).toHaveTextContent("元に戻しています…");
    expect(answerRestore.mock.calls).toEqual([["/api/v1/articles/5/restore"]]);
    waiting.resolve(Response.json(ARTICLE));

    const opened = await screen.findByRole("link", { name: "記事を開く" });
    expect(opened).toHaveAttribute("href", "/articles/5?category=Backend&page=2");
    expect(notice()).toHaveTextContent(/^元に戻しました。/);
    expect(notice()).toHaveFocus(); // 押したボタンがなくなっても、続けてリンクを選べる
    expect(client.getQueryState(list)?.isInvalidated).toBe(true);
  });

  it("元に戻せなければ、理由を伝えて、もう一度試せるようにする", async () => {
    answerRestore.mockImplementationOnce(refused(503, "database-unavailable"));
    answerRestore.mockImplementationOnce(unanswered); // 返事がなければ、戻っていることがある
    const { client, user, ask, leave } = open();
    await ask();
    await user.click(button("削除する"));
    const undo = await screen.findByRole("button", { name: "元に戻す" });
    leave();
    const list = articlesQuery(LISTING.conditions).queryKey;
    await user.click(undo);
    for (const text of [
      "元に戻せませんでした。database-unavailable の理由。",
      "元に戻せたか、分かりません。API から返事がありません。",
    ]) {
      await waitFor(() => expect(notice()).toHaveTextContent(text));
      client.setQueryData(list, LISTING);
      await user.click(button("もう一度試す"));
      // 戻っていれば、一覧で見つけられるように、受け取り直す
      await waitFor(() => expect(client.getQueryState(list)?.isInvalidated).toBe(true));
    }
    await waitFor(() => expect(notice()).toHaveTextContent(/^元に戻しました。/));
  });

  it.each([
    ["元に戻したら", () => Response.json(ARTICLE), /^元に戻しました。/],
    ["元に戻した返事が届かなくても", unanswered, /^元に戻せたか、分かりません。/],
  ])("一覧が届く前に%s、同じ記事を、また消せる", async (_, result, text) => {
    answerRestore.mockImplementationOnce(result);
    const { client, user, ask, preview } = open();
    const list = articlesQuery(LISTING.conditions).queryKey;
    const invalidated = () => client.getQueryState(list)?.isInvalidated;
    preview(); // 一覧の始めの記事として見えているので、一覧が入れ替わるまで、この部品も残る
    client.setQueryData(articleQuery(5).queryKey, ARTICLE);
    await ask();
    await user.click(button("削除する"));
    await user.click(await screen.findByRole("button", { name: "元に戻す" }));
    await waitFor(() => expect(notice()).toHaveTextContent(text));
    expect(client.getQueryData(articleQuery(5).queryKey)).toEqual(ARTICLE);

    client.setQueryData(list, LISTING);
    await ask();
    await user.click(button("削除する"));
    await waitFor(() => expect(answer).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(invalidated()).toBe(true)); // 消した記事を、一覧からもなくす
  });

  it.each([
    ["消したまま閉じたら、受け取った記事を忘れる", false],
    ["元に戻してから閉じたら、受け取った記事を忘れない", true],
  ])("%s", async (_, restored) => {
    const { client, user, ask, leave } = open();
    client.setQueryData(articleQuery(5).queryKey, ARTICLE);
    await ask();
    await user.click(button("削除する"));
    const undo = await screen.findByRole("button", { name: "元に戻す" });
    if (restored) {
      await user.click(undo);
      await screen.findByRole("link", { name: "記事を開く" });
    }
    leave();
    expect(client.getQueryData(articleQuery(5).queryKey)).toEqual(restored ? ARTICLE : undefined);
  });

  it("題名が同じ記事とも見分けられるように見せ、確かめるまでは消さない", async () => {
    const { user } = open();
    expect(dialog()).not.toBeInTheDocument();
    await user.click(start());

    expect(dialog()).toHaveAccessibleDescription(
      /^記事 5: ?副題 Backend Sato 2025\/9\/20 削除した直後なら、元に戻せます。$/,
    );
    // 開くと、はじめのボタンに現在地が移る。続けて Enter キーを押しても、消えない
    const choices = within(dialog()!).getAllByRole("button");
    expect(choices.map(({ textContent }) => textContent)).toEqual(["キャンセル", "削除する"]);

    await user.click(choices[0]!);
    expect(dialog()).not.toBeInTheDocument();
    expect(answer).not.toHaveBeenCalled();
    expect(place()).toBe("/articles/5?category=Backend&page=2");
  });

  it("枠を開いてから、続けて触れている間は、「削除する」に当たっても消さない", async () => {
    const { user } = open();
    const press = async (wait: number) => {
      act(() => vi.advanceTimersByTime(wait));
      await user.click(button("削除する"));
    };
    await user.click(start());
    for (const wait of [300, 500, 500]) await press(wait);
    await user.click(button("キャンセル"));

    act(() => vi.advanceTimersByTime(700));
    await user.click(start());
    await press(500); // 開き直したときも、受け付けるまで待つ
    expect(answer).not.toHaveBeenCalled();
    await press(700);
    expect(answer).toHaveBeenCalledTimes(1);
  });

  it("閉じてすぐに、もう一度押しても、開き直す", async () => {
    const { user } = open();
    await user.click(start());
    const frame = dialog() as HTMLDialogElement;
    frame.open = false; // ブラウザーが、閉じたことを知らせてくるのは、ボタンに現在地が戻った後
    await user.click(start());
    fireEvent(frame, new Event("close"));
    expect(dialog()).toHaveTextContent("記事 5: 副題");
  });

  it("読んだときの版を添えて消し、同じ条件の一覧に、履歴を増やさずに戻って伝える", async () => {
    const { user, ask } = open();
    const entries = window.history.length;
    await ask();
    await user.click(button("削除する"));

    await waitFor(() => expect(notice()).toHaveTextContent(/^削除しました元に戻す/));
    expect(answer.mock.calls).toEqual([["/api/v1/articles/5?version=3"]]);
    expect(dialog()).not.toBeInTheDocument();
    expect(place()).toBe("/articles?category=Backend&page=2");
    expect(window.history.length).toBe(entries);
  });

  it.each([
    ["1 件だけの記事を開いて", 1, true, ""],
    ["1 件だけの記事を選ばずに見て", 1, false, ""],
    ["2 件ある記事の 1 件を開いて", 2, true, "&page=2"],
  ])("最後のページに%s消すと、記事のあるページに戻る", async (_, count, opened, page) => {
    const { client, user, ask, preview } = open();
    const items = [5, 6].slice(0, count).map((id) => ({ ...ARTICLE, id, excerpt: "" }));
    client.setQueryData(articlesQuery(LISTING.conditions).queryKey, { ...LISTING, items });
    if (!opened) preview();
    await ask();
    await user.click(button("削除する"));

    await waitFor(() => expect(notice()).toHaveTextContent(/^削除しました元に戻す/));
    expect(place()).toBe(`/articles?category=Backend${page}`);
  });

  it("記事のないページと並べて開いた記事を消すと、消した後の最後のページに戻る", async () => {
    const { client, user, ask } = open(ARTICLE, 9);
    const conditions = parseConditions({ category: "Backend", page: "9" });
    client.setQueryData(articlesQuery(conditions).queryKey, { ...LISTING, page: 9, total: 41 });
    await ask();
    await user.click(button("削除する"));

    await waitFor(() => expect(notice()).toHaveTextContent(/^削除しました元に戻す/));
    expect(place()).toBe("/articles?category=Backend&page=2"); // 残った 40 件は、2 ページに収まる
  });

  it("消した記事が一覧の始めにあっても、一覧だけを先に受け取り直す", async () => {
    const { client, user, ask, preview } = open();
    const list = articlesQuery(parseConditions({ category: "Backend", page: "2" })).queryKey;
    client.setQueryData(list, LISTING);
    client.setQueryData(articleQuery(5).queryKey, ARTICLE);
    await ask();
    await user.click(button("削除する"));
    await waitFor(() => expect(notice()).toHaveTextContent(/^削除しました元に戻す/));
    preview();

    expect(client.getQueryState(list)?.isInvalidated).toBe(true);
    // 見えている間に受け取り直すと、一覧が入れ替わる前に、見つからないと伝えてしまう
    expect(client.getQueryState(articleQuery(5).queryKey)?.isInvalidated).toBe(false);
  });

  it("選ばずに見ていた記事を消しても、一覧を受け取り直し、現在地を失わない", async () => {
    const { client, user, ask, preview } = open();
    const list = articlesQuery(parseConditions({ category: "Backend", page: "2" })).queryKey;
    client.setQueryData(list, LISTING);
    preview();
    await ask();
    await user.click(button("削除する"));

    await waitFor(() => expect(client.getQueryState(list)?.isInvalidated).toBe(true));
    expect(screen.getByRole("article")).toHaveFocus();
  });

  it("確かめている間に記事が更新されても、見せたものを変えず、その版だけを消そうとする", async () => {
    answer.mockImplementation(refused(409, "article-conflict"));
    const { user, ask, receive } = open();
    await ask();
    receive({ ...ARTICLE, title: "書き換えた題名", version: 4 });
    expect(dialog()).toHaveTextContent("記事 5: 副題");
    await user.click(button("削除する"));
    expect(answer).toHaveBeenLastCalledWith("/api/v1/articles/5?version=3");

    await user.click(await screen.findByRole("button", { name: "最新の内容を確かめる" }));
    await user.click(start());
    expect(dialog()).toHaveTextContent("書き換えた題名");
  });

  it("ほかの人が更新していたら、消さずに理由を伝え、最新の内容を先に読んでもらう", async () => {
    answer.mockImplementation(refused(409, "article-conflict"));
    const { client, user, ask } = open();
    client.setQueryData(articleQuery(5).queryKey, ARTICLE);
    await ask();
    await user.click(button("削除する"));

    expect(await screen.findByRole("alert")).toHaveTextContent("article-conflict の理由");
    expect(client.getQueryState(articleQuery(5).queryKey)).toHaveProperty("isInvalidated", true);
    const next = button("最新の内容を確かめる");
    expect(within(dialog()!).getAllByRole("button")).toEqual([next]);
    expect(next).toHaveFocus(); // 押したボタンが入れ替わっても、現在地を失わない

    await user.click(next);
    expect(dialog()).not.toBeInTheDocument();
    expect(screen.getByRole("article")).toHaveFocus();
    expect(place()).toBe("/articles/5?category=Backend&page=2");

    await user.click(start());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(button("削除する")).toBeVisible();
  });

  it("ほかの人の更新で断られた後は、Esc キーで閉じても、最新の内容を始めから見せる", async () => {
    answer.mockImplementation(refused(409, "article-conflict"));
    const { user, ask } = open();
    await ask();
    await user.click(button("削除する"));
    await screen.findByRole("alert");
    shut();
    expect(screen.getByRole("article")).toHaveFocus();
  });

  it("枠を開いたまま「戻る」で閉じても、一覧の始めの記事として残るなら、枠を閉じる", async () => {
    const { ask, preview } = open();
    await ask();
    preview();
    expect(dialog()).not.toBeInTheDocument();
  });

  it("見えている記事の行を押し、その画面が届く前に枠を開いても、枠は閉じない", async () => {
    const { user, preview, receive } = open();
    preview();
    window.history.replaceState(null, "", "/articles/5?category=Backend&page=2"); // URL は先に変わる
    await user.click(start());
    receive(ARTICLE);
    expect(dialog()).toBeInTheDocument();
  });

  it("ほかの人の更新で断られた後に「戻る」で閉じたら、もう読んでいないので、現在地を記事へ移さない", async () => {
    answer.mockImplementation(refused(409, "article-conflict"));
    const { user, ask, preview } = open();
    await ask();
    await user.click(button("削除する"));
    await screen.findByRole("alert");
    preview();
    expect(dialog()).not.toBeInTheDocument();
    expect(screen.getByRole("article")).not.toHaveFocus();
  });

  it("返事が届かないまま、枠と一緒に記事を閉じたら、記事があるかを尋ね、消えていたと伝える", async () => {
    answer.mockImplementation(unanswered);
    answerRead.mockImplementation(NOT_FOUND);
    const { client, user, ask, leave } = open();
    await ask();
    await user.click(button("削除する"));
    await screen.findByRole("alert");
    const list = articlesQuery(LISTING.conditions).queryKey;
    client.setQueryData(list, LISTING);
    leave();
    await waitFor(() => expect(notice()).toHaveTextContent("すでに削除されています"));
    expect(answerRead.mock.calls).toEqual([["/api/v1/articles/5"]]);
    expect(client.getQueryState(list)?.isInvalidated).toBe(true);
  });

  it("返事がなければ、もう一度試せる。先に消えていたら、そう伝えて一覧に戻る", async () => {
    answer.mockImplementationOnce(unanswered);
    const { user, ask } = open();
    await ask();
    await user.click(button("削除する"));
    expect(await screen.findByRole("alert")).toHaveTextContent("削除できたか、分かりません");
    expect(place()).toBe("/articles/5?category=Backend&page=2");

    answer.mockImplementation(NOT_FOUND);
    await user.click(button("削除する"));
    await waitFor(() => expect(notice()).toHaveTextContent("すでに削除されています"));
    expect(button("元に戻す")).toBeVisible(); // はじめに送ったときに、消えていたのかもしれない
    expect(dialog()).not.toBeInTheDocument();
    expect(place()).toBe("/articles?category=Backend&page=2");
  });

  it("返事を待つ間は、続けて送らず、やめたように見せない", async () => {
    const waiting = deferred<Response>();
    answer.mockReturnValue(waiting.promise);
    const { user, ask } = open();
    await ask();
    expect(fireEvent(dialog()!, new Event("cancel", { cancelable: true }))).toBe(true);
    await user.click(button("削除する"));

    await user.click(within(dialog()!).getByRole("button", { name: "削除しています…" }));
    await user.click(button("キャンセル"));
    expect(fireEvent(dialog()!, new Event("cancel", { cancelable: true }))).toBe(false); // Esc キー
    expect(dialog()).toBeInTheDocument();
    expect(answer).toHaveBeenCalledTimes(1);

    waiting.resolve(refused(503, "database-unavailable")());
    expect(await screen.findByRole("alert")).toHaveTextContent("database-unavailable の理由");
    expect(button("削除する")).toHaveAttribute("aria-disabled", "false");
  });

  it.each([
    ["消せなければ、そう", refused(503, "x"), "記事を削除できませんでした", ARTICLE],
    ["返事がなければ、分からないと", unanswered, "削除できたか、分かりません", undefined],
  ])(
    "返事を待つ間に枠が閉じても、消している途中だと分かる。%s伝える",
    async (_, result, text, kept) => {
      const waiting = deferred<void>();
      answer.mockImplementation(() => waiting.promise.then(result));
      const { client, user, ask } = open();
      client.setQueryData(articleQuery(5).queryKey, ARTICLE);
      await ask();
      await user.click(button("削除する"));
      shut(); // Esc キーを続けて押すと、断っても、ブラウザーが閉じる
      await user.click(button("削除しています…"));
      expect(dialog()).toBeInTheDocument();
      shut();

      waiting.resolve();
      await waitFor(() => expect(notice()).toHaveTextContent(text));
      expect(start()).toBeVisible();
      expect(client.getQueryData(articleQuery(5).queryKey)).toEqual(kept);
    },
  );

  it.each([
    ["消えたら、消した記事を忘れて", DELETED, /^削除しました元に戻す/, false],
    ["すでに消えていたら、消した記事を忘れて", NOT_FOUND, /すでに/, false],
    ["消せなければ、記事を開くリンクを添えて", refused(503, "x"), /できませんでした/, true],
  ])(
    "返事を待つ間にほかの画面へ移っていたら、移らせずに、%s伝える",
    async (_, result, text, kept) => {
      const waiting = deferred<Response>();
      answer.mockReturnValue(waiting.promise);
      const { client, user, ask, leave } = open();
      client.setQueryData(articleQuery(5).queryKey, ARTICLE);
      await ask();
      await user.click(button("削除する"));
      window.history.replaceState(null, "", "/articles/8");
      leave();

      waiting.resolve(result());
      await waitFor(() => expect(notice()).toHaveTextContent(text));
      expect(place()).toBe("/articles/8");
      expect(client.getQueryData(articleQuery(5).queryKey)).toEqual(kept ? ARTICLE : undefined);
      const link = screen.queryByRole("link", { name: "記事を開く" });
      expect(link?.getAttribute("href")).toBe(
        kept ? "/articles/5?category=Backend&page=2" : undefined,
      );
    },
  );
});
