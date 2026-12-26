import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ArticleInput } from "@/lib/api/schema";
import { DraftStore, EMPTY_DRAFT } from "@/lib/draft";
import { deferred } from "@/test/deferred";
import { renderInApp } from "@/test/render";
import { NewArticle } from "./new-article";

const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/articles/new",
}));

const facet = (name: string) => ({ name, count: 1 });
const CHOICES = {
  categories: ["Backend", "DevOps"].map(facet),
  authors: ["Sato"].map(facet),
  years: [],
};
const WRITTEN = { title: "題名", content: "本文", author: "Mori", category: "Backend" };

const post = vi.fn<(input: ArticleInput) => Response | Promise<Response>>();
/** 投稿に付いていた番号。送った順 */
let keys: (string | null)[];
const getChoices = vi.fn<() => Response>();

beforeEach(() => {
  localStorage.clear();
  router.replace.mockClear();
  keys = [];
  post.mockReset().mockImplementation((input) => Response.json({ id: 7, ...input }));
  getChoices.mockReset().mockImplementation(() => Response.json(CHOICES));
  vi.stubGlobal("fetch", async (request: Request) => {
    if (request.method !== "POST") return getChoices();
    keys.push(request.headers.get("idempotency-key"));
    return post(await request.json());
  });
});

afterEach(() => onlineManager.setOnline(true));

/** API が断るときの返事 */
function refuse(errors: Record<string, string>) {
  return Response.json(
    {
      type: "/problems/invalid-input",
      title: "入力に間違いがあります",
      detail: "直してください",
      errors: Object.entries(errors).map(([field, message]) => ({ field, message })),
    },
    { status: 422 },
  );
}

/** データベースが止まっているときの返事 */
const unavailable = () =>
  Response.json(
    {
      type: "/problems/database-unavailable",
      title: "データベースが応答しません",
      detail: "少し待ってください",
      errors: [],
    },
    { status: 503 },
  );

const title = () => screen.getByRole("textbox", { name: "タイトル" });
const body = () => screen.getByRole("textbox", { name: "本文" });
const author = () => screen.getByRole("combobox", { name: "著者" });
const publish = () => screen.getByRole("button", { name: /公開/ });
const notice = () => screen.getByRole("region", { name: "お知らせ" });

/** ブラウザーに残っている書きかけ */
const kept = (name = "new") => new DraftStore(name).read().written?.draft;

function open(draft: Partial<ArticleInput> = {}, deleted?: string) {
  new DraftStore(deleted ?? "new").write({ draft: { ...EMPTY_DRAFT, ...draft } });
  return { user: userEvent.setup(), ...renderInApp(<NewArticle deleted={deleted} />) };
}

describe("NewArticle", () => {
  it("公開すると、書いたものを送り、記事を開く。開くまでは、続けて押せない", async () => {
    const answer = deferred<Response>();
    post.mockReturnValue(answer.promise);
    const { user } = open({ ...WRITTEN, published_at: "2026-01-31T09:00" });

    await user.click(publish());
    expect(publish()).toHaveTextContent("公開しています…");
    expect(publish()).toHaveFocus();
    expect(title()).toBeDisabled();
    await user.click(publish());
    expect(post).toHaveBeenCalledExactlyOnceWith({ ...WRITTEN, published_at: "2026-01-31T09:00" });

    answer.resolve(Response.json({ id: 7 }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledExactlyOnceWith("/articles/7"));
    expect(notice()).toHaveTextContent("公開しました");
    expect(publish()).toHaveTextContent("公開しています…");
    expect(title()).toHaveValue("題名"); // 記事が開くまでに、欄を空にして見せない
    expect(kept()).toEqual({ ...EMPTY_DRAFT, author: "Mori" });
  });

  it.each([
    ["公開でき", () => Response.json({ id: 7 })],
    // 返事だけが失われて、公開はできていることがある
    ["返事が届かなかっ", () => Promise.reject(new TypeError("Failed to fetch"))],
  ])("%sたら、一覧や候補を受け取り直す", async (_, answer) => {
    post.mockImplementation(answer);
    const { user } = open(WRITTEN);
    await screen.findByRole("radio", { name: "Backend" });
    getChoices.mockImplementation(() =>
      Response.json({ ...CHOICES, categories: [facet("Security")] }),
    );

    await user.click(publish());
    expect(await screen.findByRole("radio", { name: "Security" })).toBeInTheDocument();
  });

  it("画面が描き直される前に 2 回押しても、1 回だけ送る", async () => {
    open(WRITTEN);
    await act(async () => {
      publish().click();
      publish().click();
    });
    expect(post).toHaveBeenCalledTimes(1);
  });

  it("返事を待つ間にほかの画面へ移ったら、記事を開かない。戻っていたら、開く", async () => {
    const [first, second] = [deferred<Response>(), deferred<Response>()];
    post.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const { user, rerender } = open(WRITTEN);
    await user.click(publish());
    rerender(null);
    await act(async () => first.resolve(Response.json({ id: 7 })));
    expect(router.replace).not.toHaveBeenCalled();

    rerender(<NewArticle />);
    expect(title()).toHaveValue("");
    await user.type(title(), "次の題名");
    await user.click(publish());
    rerender(null);
    rerender(<NewArticle />);
    expect(title()).toHaveValue("次の題名");
    await user.click(publish());
    expect(post).toHaveBeenCalledTimes(2);
    second.resolve(Response.json({ id: 8 }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledExactlyOnceWith("/articles/8"));
  });

  it("ほかの画面にいる間に返事が届かなければ、公開できなかったとは言わない", async () => {
    const answer = deferred<Response>();
    post.mockReturnValue(answer.promise);
    const { user, rerender } = open(WRITTEN);
    await user.click(publish());
    rerender(null);
    answer.reject(new TypeError("Failed to fetch"));

    await waitFor(() => expect(notice()).toHaveTextContent("公開できたか、分かりません"));
    expect(kept()).toMatchObject(WRITTEN);
  });

  it.each([
    ["新しい記事", undefined, "書く画面を開く", "/articles/new"],
    ["消された記事の書きかけ", "7", "編集する画面を開く", "/articles/7/edit"],
  ])(
    "%sが、ほかの画面にいる間に断られたら、そこで伝える。戻ると、最初の間違いへ移る",
    async (_, deleted, name, path) => {
      const answer = deferred<Response>();
      post.mockReturnValue(answer.promise);
      const { user, rerender } = open(WRITTEN, deleted);
      await user.click(publish());
      rerender(null);
      answer.resolve(refuse({ author: "長すぎます" }));
      await waitFor(() => expect(notice()).toHaveTextContent("公開できませんでした"));
      expect(screen.getByRole("link", { name })).toHaveAttribute("href", path);
      expect(kept(deleted)).toMatchObject(WRITTEN);

      rerender(<NewArticle deleted={deleted} />);
      expect(author()).toHaveAccessibleDescription("長すぎます");
      expect(author()).toHaveFocus();
    },
  );

  it("断られたら、理由をその欄のそばに出し、最初の間違いへ移る", async () => {
    post.mockImplementation(() => refuse({ author: "長すぎます", content: "短すぎます" }));
    const { user } = open(WRITTEN);
    await user.click(publish());

    await waitFor(() => expect(body()).toHaveFocus());
    expect(body()).toBeInvalid();
    expect(body()).toHaveAccessibleDescription("短すぎます");
    expect(author()).toHaveAccessibleDescription("長すぎます");
    expect(title()).toBeValid();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(notice()).toHaveTextContent(/^$/);
  });

  it("直すところが 2 つ以上あれば、送るボタンの近くにまとめ、選ぶと、その欄へ移る", async () => {
    post.mockImplementation(() =>
      refuse({
        title: "入力してください",
        content: "入力してください",
        category: "入力してください",
      }),
    );
    const { user } = open({ author: "Mori" });
    const left = () => screen.queryByRole("group", { name: /^直すところが/ });
    expect(left()).not.toBeInTheDocument();
    await screen.findByRole("radio", { name: "Backend" });
    await user.click(publish());
    await waitFor(() => expect(title()).toHaveFocus());

    expect(left()).toHaveAccessibleName("直すところが 3 つあります");
    // 数が変わったときに、数字だけでなく、文の全体を読み上げる
    const spoken = screen.getByText("直すところが 3 つあります");
    expect(spoken).toHaveAttribute("aria-live", "polite");
    expect(spoken).toHaveAttribute("aria-atomic", "true");
    const names = within(left()!).getAllByRole("button");
    expect(names.map((name) => name.textContent)).toEqual(["タイトル", "本文", "カテゴリ"]);
    await user.click(names[2]!);
    expect(screen.getByRole("radio", { name: "Backend" })).toHaveFocus();
    await user.click(names[1]!);
    expect(body()).toHaveFocus();

    await user.keyboard("本文");
    expect(left()).toHaveAccessibleName("直すところが 2 つあります");
    await user.type(title(), "題名");
    expect(left()).not.toBeInTheDocument(); // 残りの 1 つは、その欄のそばで伝えている
    expect(screen.getByRole("radiogroup", { name: /カテゴリ/ })).toBeInvalid();
  });

  it("長すぎるものは、公開する前から、今の長さと一緒に伝える", async () => {
    const { user } = open({ title: "あ".repeat(200) });
    expect(title()).toBeValid();

    await user.type(title(), "い");
    expect(title()).toBeInvalid();
    expect(title()).toHaveAccessibleDescription(
      "200 文字以内で入力してください。今は 201 文字です。",
    );
    await user.keyboard("{Backspace}");
    expect(title()).toBeValid();
    expect(post).not.toHaveBeenCalled();
  });

  it("初めて使う名前を著者に書いたら、新しい著者になると伝える", async () => {
    const { user } = open();
    await waitFor(() => expect(document.querySelector("datalist option")).toBeInTheDocument());
    const isNew = () => screen.queryByText("新しい著者です") !== null;

    await user.type(author(), "sa");
    expect(isNew()).toBe(false); // 「Sato」を書いている途中かもしれない
    await user.tab();
    expect(isNew()).toBe(true);
    expect(author()).toHaveAccessibleDescription("新しい著者です");

    await user.clear(author());
    await user.type(author(), " Sato ");
    expect(isNew()).toBe(false);
    await user.type(author(), "shi");
    expect(isNew()).toBe(true);

    // 「さとう」を「佐藤」に変換している途中かもしれない
    fireEvent.compositionStart(author());
    fireEvent.change(author(), { target: { value: "さとう" } });
    expect(isNew()).toBe(false);
    fireEvent.compositionEnd(author());
    expect(isNew()).toBe(true);
  });

  it("直した欄の理由だけが消え、断られたときの内容に戻すと、また出る", async () => {
    post.mockImplementation(() => refuse({ title: "だめです", author: "長すぎます" }));
    const { user } = open(WRITTEN);
    await user.click(publish());
    await waitFor(() => expect(title()).toHaveFocus());

    await user.keyboard("{End}あ");
    expect(title()).toBeValid();
    expect(author()).toBeInvalid();
    await user.keyboard("{Backspace}");
    expect(title()).toHaveAccessibleDescription("だめです");
  });

  it("もう一度送っている間も、前の理由を残し、次の返事と入れ替える", async () => {
    const answer = deferred<Response>();
    post.mockImplementationOnce(() => refuse({ title: "だめです" }));
    post.mockReturnValueOnce(answer.promise);
    const { user } = open(WRITTEN);
    await user.click(publish());
    await waitFor(() => expect(title()).toHaveFocus());

    await user.click(publish());
    expect(title()).toHaveAccessibleDescription("だめです");
    answer.resolve(refuse({ author: "長すぎます" }));
    await waitFor(() => expect(author()).toHaveFocus());
    expect(title()).toBeValid();
  });

  it.each([
    ["項目の間違いではない", unavailable, "データベースが応答しません"],
    ["知らない項目の間違い", () => refuse({ slug: "だめです" }), "入力に間違いがあります"],
  ])("%sなら、理由をボタンのそばに出し、現在地は動かさない", async (_, answer, reason) => {
    post.mockImplementation(answer);
    const { user } = open(WRITTEN);
    await user.click(publish());

    expect(await screen.findByRole("alert")).toHaveTextContent(reason);
    await waitFor(() => expect(title()).toBeEnabled());
    expect(publish()).toHaveFocus();
    expect(screen.queryByRole("button", { name: "もう一度試す" })).not.toBeInTheDocument();
  });

  it("ネットワークにつながっていなくても、待ち続けずに、送れなかったことを伝える", async () => {
    onlineManager.setOnline(false);
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    post.mockRejectedValue(new TypeError("Failed to fetch"));
    const { user } = open(WRITTEN);
    await user.click(publish());

    const reason = await screen.findByRole("alert");
    expect(reason).toHaveTextContent("公開できたか、分かりません");
    expect(reason).toHaveTextContent("ネットワークにつながっていません。");
    expect(body()).toHaveValue("本文");
  });

  it("返事がないまま閉じても、届かなくても、データベースが応答しなくても、同じものとして送り直す", async () => {
    post
      .mockReturnValueOnce(new Promise(() => {}))
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockImplementationOnce(unavailable);
    const { user, unmount } = open(WRITTEN);
    await user.click(publish());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    unmount();

    renderInApp(<NewArticle />);
    const reason = await screen.findByRole("alert"); // 開き直した後も、次にすることが分かる
    expect(reason).toHaveTextContent("公開できたか、分かりません");
    expect(reason).toHaveTextContent("そのまま、もう一度公開してください。");
    await user.click(publish());
    await screen.findByText(/API から返事がありません。そのまま、もう一度公開してください。/);
    await user.click(publish());
    await screen.findByText("データベースが応答しません");
    await user.click(publish());

    await waitFor(() => expect(router.replace).toHaveBeenCalled());
    // 公開日時は、選んでいなければ送らない。API が、記事を作るときに決める
    expect(post.mock.calls).toEqual(Array(4).fill([WRITTEN]));
    expect(new Set(keys).size).toBe(1);
  });

  it("公開できたか分からないまま書き直したら、一覧を確かめるように伝える", async () => {
    post.mockRejectedValue(new TypeError("Failed to fetch"));
    const { user } = open(WRITTEN);
    await user.click(publish());
    await screen.findByText(/そのまま、もう一度公開してください。/);

    await user.type(title(), "を直す");
    expect(screen.getByRole("alert")).toHaveTextContent(/書き直す前の内容で.*一覧を確かめて/);
    await user.keyboard("{Backspace>3/}"); // 書き戻せば、同じものになる
    expect(screen.getByRole("alert")).toHaveTextContent("そのまま、もう一度公開してください。");
  });

  const LOOK_FIRST = /書き直す前の内容で、もう公開できているかもしれません。一覧を確かめて/;
  it.each([
    [
      "間違いがあって",
      () => refuse({ title: "だめです" }),
      "前に公開したときの返事を、受け取れていません。",
      /そのまま、もう一度公開してください。/, // 間違いのあったものは、公開されていない
    ],
    [
      "返事がなくて",
      () => Promise.reject(new TypeError("Failed to fetch")),
      "API から返事がありません。",
      LOOK_FIRST,
    ],
    [
      "データベースが応答しなくて",
      unavailable,
      "データベースが応答しません少し待ってください",
      LOOK_FIRST,
    ],
  ])(
    "書き直したものが%s公開できなければ、理由と、書き直す前の内容で公開できているかもしれないことを伝える",
    async (_, answer, why, afterwards) => {
      post.mockRejectedValueOnce(new TypeError("Failed to fetch")).mockImplementationOnce(answer);
      const { user } = open(WRITTEN);
      await user.click(publish());
      await screen.findByText(/そのまま、もう一度公開してください。/);

      await user.type(title(), "を直す");
      await user.click(publish());
      await waitFor(() => expect(keys).toHaveLength(2));
      await waitFor(() => expect(title()).toBeEnabled());
      expect(screen.getByRole("alert")).toHaveTextContent(why);
      expect(screen.getByRole("alert")).toHaveTextContent(LOOK_FIRST);

      // 書き戻せば、同じものとして送り直す
      await user.type(title(), "{Backspace>3/}");
      expect(screen.getByRole("alert")).toHaveTextContent(afterwards);
      await user.click(publish());
      await waitFor(() => expect(router.replace).toHaveBeenCalled());
      expect(post.mock.calls[2]).toEqual([WRITTEN]);
      expect(keys[2]).toBe(keys[0]);
    },
  );

  it("断られたら、公開されていないので、次は別のものとして送る", async () => {
    post.mockImplementation(() => refuse({ title: "入力してください" }));
    const { user } = open(WRITTEN);
    await user.click(publish());
    await waitFor(() => expect(title()).toBeInvalid());

    await user.click(publish());
    await waitFor(() => expect(keys).toHaveLength(2));
    expect(keys[1]).not.toBe(keys[0]);
  });

  it("すべて消すと、前に断られた理由も消える", async () => {
    post.mockImplementation(() => refuse({ title: "入力してください" }));
    const { user } = open({ content: "本文" });
    await user.click(publish());
    await waitFor(() => expect(title()).toBeInvalid());

    await user.click(screen.getByRole("button", { name: "すべて消す" }));
    expect(title()).not.toHaveAccessibleDescription();
  });

  it("カテゴリを受け取れなくても、ほかの欄は書ける。試し直すと、選べるようになる", async () => {
    getChoices.mockImplementationOnce(() => Response.error());
    const { user } = open();

    await user.click(await screen.findByRole("button", { name: "もう一度試す" }));
    await user.click(await screen.findByRole("radio", { name: "DevOps" }));
    await user.type(author(), "Mori");
    expect(kept()).toMatchObject({ category: "DevOps", author: "Mori" });
  });

  it("書かなければ公開できない項目には、「必須」と添える", () => {
    open();
    const marks = screen.getAllByText("必須").map((mark) => mark.parentElement!.textContent);
    expect(marks).toEqual(["タイトル必須", "本文必須", "著者必須", "カテゴリ必須"]);
  });

  it("題名に改行を貼り付けても、1 行にする", async () => {
    const { user } = open();
    act(() => title().focus());

    await user.paste("1 行目\n2 行目\r\n");
    expect(title()).toHaveValue("1 行目2 行目");
  });

  it("題名の欄で Enter キーを押しても、選んでいた文字は、改行に置き換わらない", async () => {
    const { user } = open();
    await user.type(title(), "題名");
    await user.tripleClick(title());
    await user.keyboard("{Enter}");
    expect(title()).toHaveValue("題名");
  });
});
