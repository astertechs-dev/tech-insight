import type { QueryClient } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { articleQuery } from "@/lib/api/queries";
import type { ArticleDetail, ArticleInput, ArticleUpdate } from "@/lib/api/schema";
import { draftOf, DraftStore } from "@/lib/draft";
import { deferred } from "@/test/deferred";
import { renderInApp } from "@/test/render";
import { EditArticle } from "./edit-article";

const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/articles/7/edit",
  useSearchParams: () => new URLSearchParams("category=DevOps"),
}));

const CONTENT = "はじめに\n\n準備をする。\n\n切り替える。";
const WRITTEN = {
  title: "題名",
  content: CONTENT,
  author: "Sato",
  category: "DevOps",
  published_at: "2026-01-31T00:00:30Z",
};

/** API の先にある記事 */
let article: ArticleDetail;

const get = vi.fn<() => Response | Promise<Response>>();
const put = vi.fn<(update: ArticleUpdate) => Response | Promise<Response>>();
const post = vi.fn<(input: ArticleInput) => Response>();

/** ほかの人が、先に保存する。 */
function saveByOther(changes: Partial<ArticleDetail>) {
  article = { ...article, ...changes, version: article.version + 1 };
}

/** 本物の API と同じように、読み込んだ後に更新されていれば断る。 */
function save({ version, ...changes }: ArticleUpdate): Response {
  if (version !== article.version) {
    return refuse(409, "article-conflict", "読み込んだ後に、この記事が更新されています");
  }
  saveByOther(changes);
  return Response.json(article);
}

/** ほかの人が、記事を消した後の返事 */
const gone = () => refuse(404, "article-not-found", "記事が見つかりません");

function refuse(status: number, type: string, title: string, errors: object[] = []) {
  return Response.json({ type: `/problems/${type}`, title, detail: "", errors }, { status });
}

beforeEach(() => {
  localStorage.clear();
  router.replace.mockClear();
  article = {
    ...WRITTEN,
    id: 7,
    created_at: "2026-01-31T00:00:30Z",
    updated_at: "2026-01-31T00:00:30Z",
    version: 1,
  };
  get.mockReset().mockImplementation(() => Response.json(article));
  put.mockReset().mockImplementation(save);
  post.mockReset().mockImplementation((input) => Response.json({ id: 8, ...input }));
  vi.stubGlobal("fetch", async (request: Request) => {
    if (request.method === "PUT") return put(await request.json());
    if (request.method === "POST") return post(await request.json());
    if (new URL(request.url).pathname === "/api/v1/articles/7") return get();
    const categories = ["Backend", "DevOps"].map((name) => ({ name, count: 1 }));
    return Response.json({ categories, authors: [], years: [] });
  });
});

const title = () => screen.getByRole("textbox", { name: "タイトル" });
const body = () => screen.getByRole("textbox", { name: "本文" });
const button = (name: string | RegExp) => screen.getByRole("button", { name });
/** 欄の近くにある、保存のボタン。見比べる枠にも、同じことをするボタンがある */
const submit = () => screen.getAllByRole("button", { name: /保存する$/ }).at(-1)!;
const write = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });
const notice = () => screen.getByRole("region", { name: "お知らせ" });

/** ほかの人が先に保存した内容と、違うところを見せる枠 */
const panel = () => screen.queryByRole("region", { name: /違うところがあります/ });
const comparison = (name: string) =>
  within(within(panel()!).getByRole("heading", { name }).closest("li")!);

/** すべて選び終えたことを伝える枠 */
const settled = () => screen.queryByRole("region", { name: "違うところは、すべて決まりました" });
const inPanel = (panel: HTMLElement | null, name: string) =>
  within(panel!).getByRole("button", { name });

/** 見比べるところの見出し */
const headings = () =>
  within(panel()!)
    .getAllByRole("heading", { level: 3 })
    .map(({ textContent }) => textContent);

const current = (name: string) => comparison(name).getByRole("group", { name: "今の記事" });
const mine = (name: string) => comparison(name).getByRole("group", { name: "あなたの変更" });

/** ブラウザーに残っている変更 */
const kept = () => new DraftStore("7").read().written?.draft;

/** 今の記事を受け取り直し、画面に届くまで待つ。 */
const receive = (client: QueryClient) =>
  act(async () => {
    await client.refetchQueries();
    await new Promise((done) => setTimeout(done)); // 届いたことは、少し後で画面に伝わる
    expect(client.getQueryData(articleQuery(7).queryKey)).toEqual(article);
  });

type Opened = Awaited<ReturnType<typeof open>>;

async function open() {
  const rendered = renderInApp(<EditArticle id={7} />);
  await waitFor(() => expect(title()).toBeEnabled());
  return { user: userEvent.setup(), ...rendered };
}

const returned = () =>
  waitFor(() =>
    expect(router.replace).toHaveBeenCalledExactlyOnceWith("/articles/7?category=DevOps"),
  );

describe("EditArticle", () => {
  it("今の内容から書き始め、変えたところだけを変えて保存し、同じ一覧の記事に戻る", async () => {
    const { user, client } = await open();
    expect(title()).toHaveValue("題名");
    expect(body()).toHaveValue(CONTENT);
    expect(screen.getByRole("combobox", { name: "著者" })).toHaveValue("Sato");
    expect(await screen.findByRole("radio", { name: "DevOps" })).toBeChecked();
    expect(screen.getByLabelText("公開日時")).toHaveValue("2026-01-31T09:00");
    expect(document.body).toHaveFocus(); // どこから直すかは分からないので、移らない

    write(title(), "新しい題名");
    expect(kept()).toMatchObject({ title: "新しい題名" });
    get.mockReturnValue(new Promise(() => {}));
    await user.click(button("保存する"));
    await returned();
    expect(put).toHaveBeenCalledExactlyOnceWith({ ...WRITTEN, title: "新しい題名", version: 1 });
    expect(client.getQueryData(articleQuery(7).queryKey)).toEqual(article); // 受け取り直さなくても見える
    expect(notice()).toHaveTextContent(/^保存しました$/);
    expect(localStorage).toHaveLength(0);
  });

  it.each([
    ["保存でき", save],
    ["返事が届かなかっ", () => Promise.reject(new TypeError("Failed to fetch"))],
  ])("%sたら、ほかの画面で見せていたものも、受け取り直す", async (_, answer) => {
    put.mockImplementation(answer);
    const { user, client } = await open();
    const list = ["一覧"];
    client.setQueryData(list, {});

    write(title(), "新しい題名");
    await user.click(button("保存する"));
    await waitFor(() => expect(client.getQueryState(list)?.isInvalidated).toBe(true));
  });

  it("保存するボタンは、変えたところがあるときだけ目立たせる", async () => {
    const { user } = await open();
    const stands = () => button("保存する").classList.contains("bg-action");
    expect(stands()).toBe(false);

    await user.type(title(), "を直す");
    expect(stands()).toBe(true);
    await user.click(button("変更を取り消す"));
    expect(stands()).toBe(false);
  });

  it("変えたところがなければ、送らずに記事へ戻る", async () => {
    const { user } = await open();
    write(title(), "新しい題名");
    write(title(), "題名");
    expect(kept()).toBeUndefined();

    await user.click(button("保存する"));
    await returned();
    expect(put).not.toHaveBeenCalled();
  });

  it("変更を取り消すと、今の記事の内容に戻る。取り消した後でも、元に戻せる", async () => {
    const { user } = await open();
    expect(screen.queryByRole("button", { name: /取り消/ })).not.toBeInTheDocument();

    write(title(), "新しい題名");
    await user.click(button("変更を取り消す"));
    expect(title()).toHaveValue("題名");
    await user.click(button("取り消した変更を元に戻す"));
    expect(title()).toHaveValue("新しい題名");
    expect(button("変更を取り消す")).toHaveFocus();
  });

  it("記事を受け取れなければ、理由を伝え、やり直せる。書きかけは、消えずに待つ", async () => {
    get.mockImplementationOnce(() =>
      refuse(503, "database-unavailable", "データベースが応答しません"),
    );
    new DraftStore("7").write({
      draft: { ...draftOf(article), title: "書きかけの題名" },
      base: { article, unsettled: [] },
    });
    renderInApp(<EditArticle id={7} />);

    expect(await screen.findByRole("alert")).toHaveTextContent("データベースが応答しません");
    expect(panel()).not.toBeInTheDocument();
    fireEvent.click(button("もう一度試す"));
    expect(await screen.findByRole("textbox", { name: "タイトル" })).toHaveValue("書きかけの題名");
  });

  it("断られたら、理由を伝え、書いたものを残す", async () => {
    put.mockImplementation(() =>
      refuse(422, "invalid-input", "だめです", [{ field: "title", message: "長すぎます" }]),
    );
    const { user } = await open();
    write(title(), "長い題名");
    await user.click(button("保存する"));

    await waitFor(() => expect(title()).toHaveFocus());
    expect(title()).toHaveAccessibleDescription("長すぎます");
    expect(kept()).toMatchObject({ title: "長い題名" });
    expect(notice()).toHaveTextContent(/^$/);

    write(title(), "題名");
    expect(kept()).toBeUndefined(); // 保存できていないと分かっているので、何も書いていないのと同じになる
  });

  it.each([
    ["保存できたら、", save, "保存しました", []],
    ["断られても、", () => refuse(503, "x", "x"), "保存できませんでした", ["編集する画面を開く"]],
    [
      "返事がなくても、",
      () => Response.error(),
      "保存できたか、分かりません",
      ["編集する画面を開く"],
    ],
    ["記事が消されていても、", gone, "記事が削除されていました", ["編集する画面を開く"]],
  ])("%s返事を待つ間に移ったほかの画面で伝える", async (_, answer, text, links) => {
    const waiting = deferred<void>();
    put.mockImplementation(async (update) => {
      await waiting.promise;
      return answer(update);
    });
    const { user, rerender } = await open();
    write(title(), "新しい題名");
    await user.click(button("保存する"));
    rerender(null);
    waiting.resolve();

    await waitFor(() => expect(notice()).toHaveTextContent(text));
    const shown = within(notice()).queryAllByRole("link");
    expect(shown.map(({ textContent }) => textContent)).toEqual(links);
    for (const link of shown) {
      expect(link).toHaveAttribute("href", "/articles/7/edit?category=DevOps");
    }
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("書きかけのある記事が、開いたときには消されていたら、書いたものを、新しい記事として公開できる", async () => {
    const draft = { ...draftOf(article), title: "書きかけの題名" };
    new DraftStore("7").write({ draft, base: { article, unsettled: [] } });
    get.mockImplementation(gone);
    renderInApp(<EditArticle id={7} />);

    await screen.findByRole("region", { name: "この記事は、削除されています" });
    expect(title()).toHaveValue("書きかけの題名");
    expect(button("新しい記事として公開する")).toBeEnabled();
  });

  it("新しい記事として公開した返事がないまま開き直したら、前に受け取った記事が残っていても、その続きから始まる", async () => {
    const draft = { ...draftOf(article), title: "書きかけの題名" };
    const post = { key: "3f1c9c0e-6f0b-4c59-9a43-5f0f7c1f0a11", sent: [draft] };
    new DraftStore("7").write({ draft, base: { article, unsettled: [] }, post });
    renderInApp(<EditArticle id={7} />);

    await screen.findByRole("region", { name: "この記事は、削除されています" });
    expect(screen.getByRole("alert")).toHaveTextContent("公開できたか、分かりません");
    expect(button("新しい記事として公開する")).toBeEnabled();
  });

  it("書きかけのない記事が消されていたら、見つからないと伝える", async () => {
    get.mockImplementation(gone);
    renderInApp(<EditArticle id={7} />);

    expect(await screen.findByRole("alert")).toHaveTextContent("記事が見つかりません");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it.each([
    [
      "保存しようとしたら",
      () => {
        put.mockImplementation(gone);
        get.mockImplementation(gone);
      },
    ],
    [
      "ほかの人の変更と合わせようとしたら",
      () => {
        saveByOther({ title: "ほかの人の題名" });
        get.mockImplementation(gone);
      },
    ],
  ])("%s、記事が消されていたら、書いたものを、新しい記事として公開できる", async (_, remove) => {
    const { user } = await open();
    write(body(), "書き直した本文");
    remove();
    await user.click(button("保存する"));

    const panel = await screen.findByRole("region", { name: "この記事は、削除されています" });
    expect(panel).toHaveFocus();
    expect(title()).toHaveValue("題名");
    expect(body()).toHaveValue("書き直した本文");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "すべて消す" })).not.toBeInTheDocument();
    // 近道のキーを続けて押しただけでは、公開しない
    expect(button("新しい記事として公開する")).not.toHaveAttribute("aria-keyshortcuts");
    expect(screen.getByRole("radio", { name: "選ぶ" })).toBeChecked();
    expect(kept()).toMatchObject({ content: "書き直した本文" });

    const errors = [{ field: "title", message: "入力してください" }];
    post.mockImplementationOnce(() => refuse(422, "invalid-input", "間違いがあります", errors));
    write(title(), "");
    await user.click(button("新しい記事として公開する"));
    await waitFor(() => expect(title()).toHaveAccessibleDescription("入力してください"));

    write(title(), "新しい題名");
    await user.click(button("新しい記事として公開する"));
    await waitFor(() => expect(router.replace).toHaveBeenCalledExactlyOnceWith("/articles/8"));
    expect(post).toHaveBeenLastCalledWith({
      ...WRITTEN,
      title: "新しい題名",
      content: "書き直した本文",
      published_at: "2026-01-31T09:00",
    });
    expect(notice()).toHaveTextContent(/^公開しました$/);
    expect(localStorage).toHaveLength(0);
  });
});

describe("消された記事が、元に戻ったとき", () => {
  const PANEL = "この記事は、削除されています";

  /** 本文を直して保存しようとし、記事が消されていたと断られる。 */
  async function refused({ user }: Opened) {
    write(body(), "書き直した本文");
    put.mockImplementationOnce(gone);
    get.mockImplementation(gone);
    await user.click(button("保存する"));
    await screen.findByRole("region", { name: PANEL });
  }
  const restore = () => get.mockImplementation(() => Response.json(article));

  /** 書いたものを、同じ記事に保存できる。新しい記事にはしない。 */
  async function saveToSame(user: Opened["user"], changes: Partial<ArticleInput>) {
    await waitFor(() => expect(button("保存する")).toBeEnabled());
    expect(screen.queryByRole("region", { name: PANEL })).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await user.click(button("保存する"));
    await returned();
    expect(article).toMatchObject(changes);
    expect(post).not.toHaveBeenCalled();
  }

  it("その場で受け取り直したら、続きを保存できる", async () => {
    const opened = await open();
    await refused(opened);
    restore();
    await receive(opened.client);
    expect(screen.getByRole("heading", { name: "記事を編集" })).toHaveFocus(); // 画面が替わっても、現在地を失わない
    expect(body()).toHaveValue("書き直した本文");
    await saveToSame(opened.user, { content: "書き直した本文" });
  });

  it("ほかの画面で受け取っていたら、開き直したときに、続きを保存できる", async () => {
    const opened = await open();
    await refused(opened);
    opened.rerender(null);
    restore();
    await act(() => opened.client.fetchQuery({ ...articleQuery(7), staleTime: 0 }));
    opened.rerender(<EditArticle id={7} />);
    expect(body()).toHaveValue("書き直した本文");
    await saveToSame(opened.user, { content: "書き直した本文" });
  });

  it("開いたときには消されていても、受け取れたら、続きを保存できる", async () => {
    const draft = { ...draftOf(article), title: "書きかけの題名" };
    new DraftStore("7").write({ draft, base: { article, unsettled: [] } });
    get.mockImplementation(gone);
    const { client } = renderInApp(<EditArticle id={7} />);
    await screen.findByRole("region", { name: PANEL });
    restore();
    await receive(client);
    expect(title()).toHaveValue("書きかけの題名");
    await saveToSame(userEvent.setup(), { title: "書きかけの題名" });
  });

  it("新しい記事として書き足した後でも、ほかの人の変更を残し、日時も変えずに保存する", async () => {
    const opened = await open();
    await refused(opened);
    write(body(), "書き足した本文");
    fireEvent.click(screen.getByRole("radio", { name: "公開したとき" }));
    restore();
    saveByOther({ title: "ほかの人の題名" });
    await receive(opened.client);
    expect(screen.getByLabelText("公開日時")).toHaveValue("2026-01-31T09:00");
    await saveToSame(opened.user, {
      title: "ほかの人の題名",
      content: "書き足した本文",
      published_at: WRITTEN.published_at,
    });
  });

  it("違うところを選び終える前に消され、書き足した後でも、同じところを見比べられる", async () => {
    const opened = await open();
    write(body(), CONTENT.replace("準備をする。", "自分の準備をする。"));
    saveByOther({ content: CONTENT.replace("準備をする。", "ほかの人の準備をする。") });
    await opened.user.click(button("保存する"));
    await waitFor(() => expect(panel()).toBeInTheDocument());
    put.mockImplementationOnce(gone);
    get.mockImplementation(gone);
    await opened.user.click(submit());
    await screen.findByRole("region", { name: PANEL });

    write(body(), `書き足した行\n\n${(body() as HTMLTextAreaElement).value}`);
    restore();
    await receive(opened.client);
    expect(headings()).toEqual(["本文の 5 行目"]);
    expect(mine("本文の 5 行目")).toHaveTextContent(/^自分の準備をする。$/);
    expect(current("本文の 5 行目")).toHaveTextContent(/^ほかの人の準備をする。$/);
  });

  it("新しい記事として公開している間なら、公開した記事を開く", async () => {
    const waiting = deferred<void>();
    const opened = await open();
    await refused(opened);
    vi.stubGlobal("fetch", posting(waiting.promise));
    await opened.user.click(button("新しい記事として公開する"));
    restore();
    await receive(opened.client);
    expect(button("公開しています…")).toBeVisible();

    waiting.resolve();
    await waitFor(() => expect(router.replace).toHaveBeenCalledExactlyOnceWith("/articles/8"));
    expect(notice()).toHaveTextContent(/^公開しました$/);
  });

  it("新しい記事として公開した返事がないままなら、二重に公開しないように、その続きから始める", async () => {
    const opened = await open();
    await refused(opened);
    post.mockImplementationOnce(() => Response.error());
    await opened.user.click(button("新しい記事として公開する"));
    expect(await screen.findByRole("alert")).toHaveTextContent("公開できたか、分かりません");
    restore();
    await receive(opened.client);
    expect(button("新しい記事として公開する")).toBeEnabled();
  });

  /** 投稿の返事だけを、`until` まで待たせる */
  function posting(until: Promise<void>) {
    const answer = globalThis.fetch;
    return async (request: Request) => {
      if (request.method === "POST") await until;
      return answer(request);
    };
  }
});

describe("保存しようとして、返事がなかったとき", () => {
  const mine = CONTENT.replace("準備", "支度");

  /** 返事が届かないようにして、保存しようとする。`saved` なら、保存はできている */
  async function sendUnanswered(user: Opened["user"], saved = true) {
    put.mockImplementationOnce((update) => {
      if (saved) save(update);
      throw new TypeError("Failed to fetch");
    });
    await user.click(submit());
    await waitFor(() => expect(title()).toBeEnabled());
    expect(screen.getByRole("alert")).toHaveTextContent("API から返事がありません");
  }

  /** 見えているとおりに保存され、自分が保存したものを、ほかの人の変更だとは伝えない。 */
  async function saveAsShown(user: Opened["user"]) {
    const [written, content] = [title(), body()].map((field) => (field as HTMLInputElement).value);
    await user.click(button("保存する"));
    await returned();
    expect(article).toMatchObject({ title: written!.trim(), content });
    expect(notice()).toHaveTextContent(/^保存しました$/);
    expect(localStorage).toHaveLength(0);
  }

  const flows: [name: string, prepare: (opened: Opened) => unknown][] = [
    ["そのまま", () => {}],
    ["題名の後ろに空白を足して", () => write(title(), "新しい題名 ")],
    ["題名だけを書き戻して", () => write(title(), "題名")],
    [
      "すべてを書き戻して",
      () => {
        write(title(), "題名");
        write(body(), CONTENT);
      },
    ],
    ["同じ行の続きを書いて", () => write(body(), mine.replace("する。", "する。急がない。"))],
    ["変更を取り消して", ({ user }) => user.click(button("変更を取り消す"))],
    [
      "題名を書き戻し、開き直して",
      async ({ unmount }) => {
        write(title(), "題名");
        unmount();
        await open();
      },
    ],
  ];
  describe.each([
    ["保存はできていて", true],
    ["API に届いていなくて", false],
  ])("%s", (_, saved) => {
    it.each(flows)("%sからまた保存すると、見えているとおりに保存される", async (_, prepare) => {
      const opened = await open();
      write(title(), "新しい題名");
      write(body(), mine);
      await sendUnanswered(opened.user, saved);
      await receive(opened.client);

      await prepare(opened);
      await saveAsShown(opened.user);
    });

    it.each([
      ["できていても", true],
      ["できていなくても", false],
    ])(
      "変更を取り消して保存し、また返事がなければ、その保存が%s、次は見えているとおりに保存される",
      async (_, savedAgain) => {
        const { user } = await open();
        write(title(), "新しい題名");
        write(body(), mine);
        await sendUnanswered(user, saved);

        await user.click(button("変更を取り消す"));
        await sendUnanswered(user, savedAgain);
        expect(title()).toHaveValue("題名");
        expect(body()).toHaveValue(CONTENT);
        await saveAsShown(user);
      },
    );
  });

  it("保存されたかを確かめられない間は、書いたものを残し、確かめられるようになったら保存する", async () => {
    const { user } = await open();
    write(title(), "新しい題名");
    get.mockImplementation(() => Response.error());
    await sendUnanswered(user);
    write(title(), "題名");
    // 開いたときの内容に戻しても、送ったものが保存されているかもしれない。もう一度押してもらう
    expect(button("保存する")).toHaveClass("bg-action");
    await user.click(button("保存する"));
    await waitFor(() => expect(title()).toBeEnabled());
    expect(router.replace).not.toHaveBeenCalled();
    expect(kept()).toMatchObject({ title: "題名" });

    get.mockImplementation(() => Response.json(article));
    await saveAsShown(user);
  });

  it("保存されたかを確かめている間に、ほかの画面へ移っても、確かめ終えてから保存する", async () => {
    const { user, rerender } = await open();
    write(title(), "新しい題名");
    get.mockImplementation(() => Response.error());
    await sendUnanswered(user);

    write(title(), "題名");
    const latest = deferred<Response>();
    get.mockReturnValueOnce(latest.promise);
    await user.click(button("保存する"));
    rerender(null);
    await act(async () => latest.resolve(Response.json(article)));
    await waitFor(() => expect(notice()).toHaveTextContent(/^保存しました$/));
    expect(article).toMatchObject({ title: "題名", version: 3 });
    expect(localStorage).toHaveLength(0);
  });

  it("題名の前後に空白を付けて送っていても、ほかの人の変更があったとは伝えない", async () => {
    const { user } = await open();
    write(title(), " 新しい題名 ");
    await sendUnanswered(user);
    await saveAsShown(user);
  });

  it("題名の前後に空白を付けて送り、保存できていたら、開き直した後に、変更があるとは伝えない", async () => {
    const { user, unmount } = await open();
    write(title(), " 新しい題名 ");
    await sendUnanswered(user);
    unmount();

    const again = await open();
    expect(article.title).toBe("新しい題名");
    expect(screen.queryByText(/^保存していない変更があります/)).not.toBeInTheDocument();
    await saveAsShown(again.user);
  });

  it("上書きしようとしたのなら、また保存すると、見えているとおりになる", async () => {
    const { user, client } = await open();
    write(body(), mine);
    saveByOther({ content: CONTENT.replace("準備", "用意") });
    await user.click(button("保存する"));
    await waitFor(() => expect(panel()).toHaveFocus());

    await sendUnanswered(user);
    await receive(client);
    expect(panel()).not.toBeInTheDocument();
    await saveAsShown(user);
  });

  it("どちらにするかを選んでから保存したのなら、選ぶ前には戻せない", async () => {
    const { user } = await open();
    write(title(), "新しい題名");
    write(body(), mine);
    saveByOther({ content: CONTENT.replace("準備", "用意") });
    await user.click(button("保存する"));
    await waitFor(() => expect(panel()).toHaveFocus());
    await user.click(button("今の記事に合わせる"));
    expect(button("合わせる前に戻す")).toBeInTheDocument();

    await sendUnanswered(user);
    expect(screen.queryByRole("button", { name: "合わせる前に戻す" })).not.toBeInTheDocument();
    write(body(), mine);
    await saveAsShown(user);
  });

  it("保存できた変更を、ほかの人が元に戻していたら、書いた続きを保存する前に、選んでもらう", async () => {
    const { user } = await open();
    write(body(), mine);
    await sendUnanswered(user);
    saveByOther({ content: CONTENT });

    write(title(), "新しい題名");
    await user.click(button("保存する"));
    await waitFor(() => expect(panel()).toHaveFocus());
    expect(headings()).toEqual(["本文の 3 行目"]);
    expect(article).toMatchObject({ title: "題名", content: CONTENT });
  });
});

describe("ほかの人が先に保存していたとき", () => {
  /** 本文の「準備をする。」を、`mine` に書き換えてある画面 */
  async function openEdited(mine = "支度をする。") {
    const opened = await open();
    write(body(), CONTENT.replace("準備をする。", mine));
    return opened;
  }

  it("違うところの変更なら、どちらも残して保存する", async () => {
    const { user } = await openEdited();
    saveByOther({ title: "ほかの人の題名", content: CONTENT.replace("切り替える", "入れ替える") });
    const answer = deferred<void>();
    put.mockImplementationOnce(save).mockImplementationOnce(async (update) => {
      await answer.promise;
      return save(update);
    });
    await user.click(button("保存する"));

    await waitFor(() => expect(put).toHaveBeenCalledTimes(2));
    expect(title()).toHaveValue("題名"); // 記事が開くまでは、見えているものを変えない
    answer.resolve();
    await returned();
    expect(article).toMatchObject({
      title: "ほかの人の題名",
      content: "はじめに\n\n支度をする。\n\n入れ替える。",
      published_at: WRITTEN.published_at,
    });
    expect(notice()).toHaveTextContent("ほかの人が先に保存した変更も、残しています");
  });

  it("合わせたものが断られても、直してほしいことを、その項目の近くで伝える", async () => {
    const { user } = await openEdited();
    saveByOther({ content: CONTENT.replace("切り替える", "入れ替える") });
    put
      .mockImplementationOnce(save)
      .mockImplementationOnce(() =>
        refuse(422, "invalid-input", "だめです", [{ field: "content", message: "長すぎます" }]),
      );
    await user.click(button("保存する"));

    await waitFor(() => expect(body()).toHaveFocus());
    expect(body()).toHaveValue("はじめに\n\n支度をする。\n\n入れ替える。");
    expect(body()).toHaveAccessibleDescription(/長すぎます/);
  });

  it("合わせたものが断られたら、書いていたところに戻って、続きを書ける", async () => {
    const { user } = await open();
    await user.type(body(), "早めに", { initialSelectionStart: CONTENT.indexOf("準備") });
    const others = CONTENT.replace("はじめに", "前置き\n\nはじめに").replace("切り", "すぐに切り");
    saveByOther({ content: others });
    put
      .mockImplementationOnce(save)
      .mockImplementationOnce(() => refuse(503, "database-unavailable", "つながりません"));
    await user.click(button("保存する"));
    await screen.findByRole("alert");

    act(() => body().focus());
    const { value, selectionEnd } = body() as HTMLTextAreaElement;
    expect(value).toBe(others.replace("準備", "早めに準備"));
    expect(value.slice(0, selectionEnd)).toBe("前置き\n\nはじめに\n\n早めに");
  });

  it("同じところなら、保存せずに、両方の内容を見せる。上書きして保存することもできる", async () => {
    const { user } = await openEdited();
    saveByOther({ content: CONTENT.replace("準備をする。", "用意をする。") });
    await user.click(button("保存する"));

    await waitFor(() => expect(panel()).toHaveFocus());
    expect(put).toHaveBeenCalledTimes(1);
    expect(current("本文の 3 行目")).toHaveTextContent("用意をする。");
    expect(mine("本文の 3 行目")).toHaveTextContent("支度をする。");
    expect(body()).toHaveValue(CONTENT.replace("準備", "支度"));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^すべて/ })).not.toBeInTheDocument();
    // 近道のキーを続けて押しただけでは、上書きしない
    expect(submit()).toHaveTextContent("上書きして保存する");
    expect(submit()).not.toHaveAttribute("aria-keyshortcuts");

    await user.click(inPanel(panel(), "上書きして保存する"));
    await returned();
    expect(article.content).toBe(CONTENT.replace("準備", "支度"));
  });

  it("枠が出た後で、直す前の文に書き戻しても、欄をほかの人の内容に変えない", async () => {
    const { user, unmount } = await openEdited();
    write(title(), "題名の案");
    saveByOther({ title: "ほかの人の題名", content: CONTENT.replace("準備", "用意") });
    await user.click(button("保存する"));
    await waitFor(() => expect(panel()).toHaveFocus());

    write(title(), "題名");
    write(body(), CONTENT);
    expect(title()).toHaveValue("題名");
    expect(body()).toHaveValue(CONTENT);
    expect(mine("タイトル")).toHaveTextContent(/^題名$/);
    expect(mine("本文の 3 行目")).toHaveTextContent(/^準備をする。$/);

    // ほかの人がまた保存した後で、開き直しても、変わらない
    unmount();
    saveByOther({ author: "Mori" });
    await open();
    expect(title()).toHaveValue("題名");
    expect(body()).toHaveValue(CONTENT);
    expect(headings()).toEqual(["タイトル", "本文の 3 行目"]);

    // 上書きしようとしたときに、また同じところが変わっていたら、見せる
    saveByOther({ title: "また変わった題名" });
    await user.click(submit());
    await waitFor(() => expect(current("タイトル")).toHaveTextContent("また変わった題名"));
    expect(title()).toHaveValue("題名");

    await user.click(submit());
    await returned();
    expect(article).toMatchObject({ title: "題名", content: CONTENT, author: "Mori" });
  });

  it.each<[string, (opened: Opened) => Promise<Opened | void>]>([
    ["書いている間に", async () => {}],
    [
      "断られた後に",
      ({ user }) => {
        const errors = [{ field: "content", message: "長すぎます" }];
        put.mockImplementationOnce(() => refuse(422, "invalid-input", "だめです", errors));
        return user.click(button("保存する"));
      },
    ],
    [
      "両方の内容を見せた後に",
      ({ user }) => {
        saveByOther({ content: CONTENT.replace("準備", "用意") });
        return user.click(button("保存する"));
      },
    ],
    [
      "書きかけを開き直した後に",
      ({ unmount }) => {
        unmount();
        return open();
      },
    ],
  ])("%sほかの人の変更を受け取っても、画面を変えず、保存するときに合わせる", async (_, prepare) => {
    const opened = await openEdited();
    const { user, client } = (await prepare(opened)) ?? opened;
    // 書いたものの見え方は、遅れて届く
    const preview = screen.getByRole("region", { name: "読む人からの見え方" });
    await within(preview).findByText("支度をする。");
    const main = screen.getByRole("main");
    const before = main.innerHTML;

    const theirs = article.content.replace("はじめに", "前置き");
    saveByOther({ title: "ほかの人の題名", content: theirs });
    await receive(client);
    expect(main.innerHTML).toBe(before);

    await user.click(submit());
    await returned();
    expect(article).toMatchObject({
      title: "ほかの人の題名",
      content: "前置き\n\n支度をする。\n\n切り替える。",
    });
  });

  it("書いている間に届いた変更は、直す前の文に書き戻しても見せず、変更を取り消した後に見せる", async () => {
    const { user, client } = await openEdited();
    saveByOther({ title: "ほかの人の題名" });
    await receive(client);
    write(body(), CONTENT);
    expect(title()).toHaveValue("題名");

    write(body(), "書き直した本文");
    await user.click(button("変更を取り消す"));
    expect(title()).toHaveValue("ほかの人の題名");
    expect(body()).toHaveValue(CONTENT);
  });

  it("両方の内容を見せた後で、変更を取り消すと、見せた今の記事に戻り、書きかけは残らない", async () => {
    const { user } = await openEdited();
    saveByOther({ content: CONTENT.replace("準備", "用意") });
    get.mockImplementation(() => Response.error());
    get.mockImplementationOnce(() => Response.json(article));
    await user.click(button("保存する"));
    await waitFor(() => expect(panel()).toHaveFocus());

    await user.click(button("変更を取り消す"));
    expect(body()).toHaveValue(article.content);
    expect(kept()).toBeUndefined();
  });

  it("ほかのタブで合わせた、新しい記事を、このタブで開いたときの内容に書き戻せる", async () => {
    const { user } = await open();
    saveByOther({ title: "ほかの人の題名" });
    const written = { ...draftOf(article), title: "自分の題名" };
    act(() => {
      new DraftStore("7").write({ draft: written, base: { article, unsettled: [] } });
      window.dispatchEvent(new StorageEvent("storage", { key: "draft:7" }));
    });
    await user.click(button("変更を取り消す"));
    expect(title()).toHaveValue("ほかの人の題名");

    write(title(), "題名");
    await user.click(button("保存する"));
    await returned();
    expect(article.title).toBe("題名");
  });

  it("ほかのタブで保存したら、保存する前の内容に戻さずに、保存した記事を見せる", async () => {
    await open();
    write(title(), "新しい題名");

    saveByOther({ title: "新しい題名" });
    act(() => {
      localStorage.clear();
      window.dispatchEvent(new StorageEvent("storage", { key: "draft:7" }));
    });

    expect(title()).toHaveValue("新しい題名");
    const changed = () => screen.queryByText(/^保存していない変更があります/);
    await waitFor(() => expect(changed()).not.toBeInTheDocument());
    expect(title()).toHaveValue("新しい題名");
  });

  it("何も書いていなければ、ほかの人の変更を受け取るたびに、今の記事の内容を見せる", async () => {
    const { client } = await open();
    saveByOther({ title: "ほかの人の題名" });
    await receive(client);
    expect(title()).toHaveValue("ほかの人の題名");
  });

  it("両方の内容を見せた後で、上に書き足しても、選んだところだけが変わる", async () => {
    const { user } = await openEdited();
    saveByOther({ content: CONTENT.replace("準備", "用意") });
    await user.click(button("保存する"));
    await waitFor(() => expect(panel()).toHaveFocus());

    const shown = current("本文の 3 行目");
    write(body(), CONTENT.replace("準備", "支度").replace("はじめに", "前置き\n\nはじめに"));
    expect(current("本文の 5 行目")).toBe(shown); // 作り直すと、読んでいた位置が、始めに戻る
    await user.click(
      comparison("本文の 5 行目").getByRole("button", { name: "今の記事に合わせる" }),
    );
    expect(body()).toHaveValue(
      CONTENT.replace("準備", "用意").replace("はじめに", "前置き\n\nはじめに"),
    );
  });

  it("上書きするのは、見せた内容だけにする", async () => {
    const { user } = await openEdited();
    saveByOther({ content: CONTENT.replace("準備", "用意") });
    await user.click(button("保存する"));
    await waitFor(() => expect(panel()).toHaveFocus());

    // 見せた後で、また同じところと、違うところが変わった
    saveByOther({ content: CONTENT.replace("準備", "段取り").replace("切り替える", "入れ替える") });
    await user.click(submit());
    await waitFor(() => expect(current("本文の 3 行目")).toHaveTextContent("段取りをする。"));
    expect(panel()).toHaveFocus();
    expect(put).toHaveBeenCalledTimes(2);

    saveByOther({ title: "ほかの人の題名" });
    await user.click(submit());
    await returned();
    expect(article).toMatchObject({
      title: "ほかの人の題名",
      content: "はじめに\n\n支度をする。\n\n入れ替える。",
    });
  });

  it("合わせた後に続きを書いて、離れても、ほかの人の変更は、自分が直したことにはならない", async () => {
    const { user, unmount } = await openEdited();
    saveByOther({ content: CONTENT.replace("準備", "用意").replace("切り替える", "入れ替える") });
    await user.click(button("保存する"));
    await waitFor(() => expect(panel()).toHaveFocus());
    write(title(), "自分の題名");
    unmount();
    saveByOther({ content: article.content.replace("入れ替える", "差し替える") });

    await open();
    expect(headings()).toEqual(["本文の 3 行目"]);
    expect(title()).toHaveValue("自分の題名");
    expect(body()).toHaveValue("はじめに\n\n支度をする。\n\n差し替える。");
  });

  it("1 か所ずつ、今の記事に合わせるか、両方を残すかを選べる。続けて選んでも、選ぶ前に戻せる", async () => {
    const { user } = await openEdited();
    write(title(), "自分の題名");
    saveByOther({ title: "ほかの人の題名", content: CONTENT.replace("準備", "用意") });
    await user.click(button("保存する"));
    await waitFor(() => expect(panel()).toHaveFocus());
    const both = CONTENT.replace("準備をする。", "用意をする。\n支度をする。");
    expect(comparison("タイトル").queryByRole("button", { name: "両方を残す" })).toBeNull();

    const shown = current("本文の 3 行目");
    await user.click(comparison("タイトル").getByRole("button", { name: "今の記事に合わせる" }));
    expect(title()).toHaveValue("ほかの人の題名");
    expect(headings()).toEqual(["本文の 3 行目"]);
    expect(current("本文の 3 行目")).toBe(shown);
    expect(screen.getByRole("heading", { name: "本文の 3 行目" })).toHaveFocus();
    await user.click(comparison("本文の 3 行目").getByRole("button", { name: "両方を残す" }));
    expect(body()).toHaveValue(both);
    expect(panel()).not.toBeInTheDocument();
    expect(settled()).toHaveFocus();
    expect(settled()).toHaveTextContent("まだ保存していません");

    await user.click(button("合わせる前に戻す"));
    expect(settled()).not.toBeInTheDocument();
    expect(title()).toHaveValue("自分の題名");
    expect(body()).toHaveValue(CONTENT.replace("準備", "支度"));
    expect(headings()).toEqual(["タイトル", "本文の 3 行目"]);

    await user.click(comparison("本文の 3 行目").getByRole("button", { name: "両方を残す" }));
    expect(screen.getByRole("heading", { name: "タイトル" })).toHaveFocus();
    await user.click(submit());
    await returned();
    expect(article).toMatchObject({ title: "自分の題名", content: both });
  });

  it("すべて選び終えたら、そこで保存できる。断られたら、理由を伝えるところで保存し直せる", async () => {
    const { user } = await openEdited();
    saveByOther({ content: CONTENT.replace("準備", "用意") });
    await user.click(button("保存する"));
    await waitFor(() => expect(panel()).toHaveFocus());
    await user.click(button("両方を残す"));

    put.mockImplementationOnce(() => refuse(503, "database-unavailable", "つながりません"));
    await user.click(inPanel(settled(), "保存する"));
    expect(await screen.findByRole("alert")).toHaveTextContent("つながりません");
    expect(settled()).not.toBeInTheDocument();
    await user.click(button("保存する"));
    await returned();
    expect(article.content).toBe(CONTENT.replace("準備をする。", "用意をする。\n支度をする。"));
  });

  it("1 か所を選んだ後、残りを手で直し終えても、そのまま続きを書ける", async () => {
    const { user } = await openEdited();
    write(title(), "自分の題名");
    saveByOther({ title: "ほかの人の題名", content: CONTENT.replace("準備", "用意") });
    await user.click(button("保存する"));
    await waitFor(() => expect(panel()).toHaveFocus());

    await user.click(comparison("タイトル").getByRole("button", { name: "今の記事に合わせる" }));
    await user.click(body());
    write(body(), CONTENT.replace("準備", "用意"));
    expect(panel()).not.toBeInTheDocument();
    expect(settled()).not.toBeInTheDocument();
    expect(body()).toHaveFocus();
  });

  it("選び終えてから、合わせる前に戻し、手で直しても、そのまま続きを書ける", async () => {
    const { user } = await openEdited();
    saveByOther({ content: CONTENT.replace("準備", "用意") });
    await user.click(button("保存する"));
    await waitFor(() => expect(panel()).toHaveFocus());

    await user.click(button("両方を残す"));
    await user.click(button("合わせる前に戻す"));
    await user.click(body());
    write(body(), CONTENT.replace("準備", "用意"));
    expect(panel()).not.toBeInTheDocument();
    expect(settled()).not.toBeInTheDocument();
    expect(body()).toHaveFocus();
  });

  it("すべて選び終えた後で変更を取り消すと、選び終えたことを伝えるのをやめる", async () => {
    const { user } = await openEdited();
    saveByOther({ content: CONTENT.replace("準備", "用意") });
    await user.click(button("保存する"));
    await waitFor(() => expect(panel()).toHaveFocus());
    await user.click(button("両方を残す"));
    expect(settled()).toBeInTheDocument();

    await user.click(button("変更を取り消す"));
    expect(settled()).not.toBeInTheDocument();
    expect(body()).toHaveValue(article.content);
  });

  it("ダブルクリックしても、同じ場所に来た次のところまでは選ばない", async () => {
    const { user } = await openEdited();
    write(title(), "自分の題名");
    saveByOther({ title: "ほかの人の題名", content: CONTENT.replace("準備", "用意") });
    await user.click(button("保存する"));
    await waitFor(() => expect(panel()).toHaveFocus());

    const choose = (name: string, how: RegExp, detail: number) =>
      fireEvent.click(comparison(name).getByRole("button", { name: how }), { detail });
    choose("タイトル", /合わせる/, 1);
    choose("本文の 3 行目", /合わせる/, 2);
    expect(headings()).toEqual(["本文の 3 行目"]);
    expect(body()).toHaveValue(CONTENT.replace("準備", "支度"));

    // 最後のところを選ぶと、保存のボタンや、ほかの欄が上がってくる
    choose("本文の 3 行目", /両方/, 1);
    fireEvent.click(inPanel(settled(), "保存する"), { detail: 2 });
    fireEvent.click(screen.getByRole("radio", { name: "Backend" }), { detail: 2 });
    expect(put).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("radio", { name: "DevOps" })).toBeChecked();
  });

  it("すべて今の記事に合わせると、変更がなくなる。元に戻すと、また選べる", async () => {
    const { user } = await openEdited();
    write(title(), "自分の題名");
    saveByOther({ title: "ほかの人の題名", content: CONTENT.replace("準備", "用意") });
    await user.click(button("保存する"));
    await waitFor(() => expect(panel()).toHaveFocus());

    await user.click(button("すべて今の記事に合わせる"));
    expect(panel()).not.toBeInTheDocument();
    expect(title()).toHaveValue("ほかの人の題名");
    expect(body()).toHaveValue(article.content);
    expect(settled()).toHaveTextContent("保存するものはありません");
    expect(within(settled()!).queryByRole("button")).not.toBeInTheDocument();

    await user.click(button("取り消した変更を元に戻す"));
    expect(mine("タイトル")).toHaveTextContent("自分の題名");
    expect(title()).toHaveValue("自分の題名");
  });

  it("書きかけを残して離れている間に変わっていたら、開いたときに両方の内容を見せる", async () => {
    const { unmount } = await openEdited();
    unmount();
    saveByOther({ content: CONTENT.replace("準備", "用意").replace("切り替える", "入れ替える") });

    await open();
    expect(current("本文の 3 行目")).toHaveTextContent("用意をする。");
    expect(body()).toHaveValue("はじめに\n\n支度をする。\n\n入れ替える。");
  });

  it("ほかの人が消したところは、「（なし）」と見せる", async () => {
    const { user } = await openEdited();
    saveByOther({ content: CONTENT.replace("準備をする。\n\n", "") });
    await user.click(button("保存する"));
    await waitFor(() => expect(panel()).toHaveFocus());

    expect(current("本文の 3 行目")).toHaveTextContent(/^（なし）$/);
    expect(mine("本文の 3 行目")).toHaveTextContent(/^支度をする。$/);
  });

  it("ほかの人が続けて消した段落が、同じ場所に並んでも、選んだところだけが枠から消える", async () => {
    article.content = `${CONTENT}\n\nおわりに`;
    const { user, unmount } = await open();
    write(title(), "自分の題名");
    write(body(), article.content.replace("準備", "支度"));
    saveByOther({ title: "ほかの人の題名", content: "はじめに\n\n切り替える。\n\nおわりに" });
    await user.click(button("保存する"));
    await waitFor(() => expect(panel()).toHaveFocus());
    write(body(), "はじめに\n\n支度をする。\n\n入れ替える。\n\nおわりに");
    unmount();
    saveByOther({ content: "はじめに\n\nおわりに" });

    await open();
    expect(headings()).toEqual(["タイトル", "本文の 3 行目", "本文の 5 行目"]);
    const choose = (name: string) =>
      user.click(comparison(name).getByRole("button", { name: "今の記事に合わせる" }));
    await choose("タイトル");
    expect(headings()).toEqual(["本文の 3 行目", "本文の 5 行目"]);
    await choose("本文の 3 行目");
    expect(headings()).toEqual(["本文の 3 行目"]);
    expect(mine("本文の 3 行目")).toHaveTextContent(/^入れ替える。$/);
    expect(title()).toHaveValue("ほかの人の題名");
    expect(body()).toHaveValue("はじめに\n\n入れ替える。\n\nおわりに");
  });

  it("ぶつかったところが多ければ、始めの 20 か所を並べる。続きも見られる", async () => {
    const paragraphs = (name: string) =>
      Array.from({ length: 125 }, (_, i) => `${name} ${i}`).join("\n\n");
    article.content = paragraphs("段落");
    const { user } = await open();
    write(body(), paragraphs("自分の段落"));
    saveByOther({ content: paragraphs("ほかの人の段落") });
    await user.click(button("保存する"));
    await waitFor(() => expect(panel()).toHaveFocus());

    expect(panel()).toHaveTextContent("下の 125 か所を、あなたの変更で上書きします");
    expect(headings()).toHaveLength(20);
    expect(panel()).toHaveTextContent("このほかに 105 か所");
    await user.click(button("続きを表示"));
    expect(headings()).toHaveLength(120);
    expect(screen.getByRole("heading", { name: "本文の 41 行目" })).toHaveFocus();
    expect(panel()).toHaveTextContent("このほかに 5 か所");
    await user.click(button("続きを表示"));
    expect(headings()).toHaveLength(125);
    expect(screen.getByRole("heading", { name: "本文の 241 行目" })).toHaveFocus();
    expect(screen.queryByRole("button", { name: "続きを表示" })).not.toBeInTheDocument();

    await user.click(button("すべて今の記事に合わせる"));
    expect(body()).toHaveValue(article.content);
  });

  it("日時は、読みやすい形で見せる", async () => {
    const { user } = await open();
    write(screen.getByLabelText("公開日時"), "2026-02-01T10:00");
    saveByOther({ published_at: "2026-02-02T03:30:00Z" });
    await user.click(button("保存する"));
    await waitFor(() => expect(panel()).toHaveFocus());

    expect(current("公開日時")).toHaveTextContent(/^2026-02-02 12:30$/);
    expect(mine("公開日時")).toHaveTextContent(/^2026-02-01 10:00$/);
  });
});
