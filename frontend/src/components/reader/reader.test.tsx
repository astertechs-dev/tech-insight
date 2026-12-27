import { act, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ArticleDetail, ArticleSummary } from "@/lib/api/schema";
import { type Conditions, parseConditions } from "@/lib/conditions";
import { deferred } from "@/test/deferred";
import { renderInApp } from "@/test/render";
import { semanticResults } from "@/test/search-results";
import { PATIENCE_MS } from "../waiting";
import { Reader } from "./reader";

const PER_PAGE = 3;
const TOTAL = 8;

/** 新しい順に 1〜8 番の記事が並ぶ、3 件ずつの一覧 */
function listPage(page: number) {
  const ids = Array.from({ length: TOTAL }, (_, i) => i + 1);
  const items = ids.slice((page - 1) * PER_PAGE, page * PER_PAGE).map(summary);
  return { items, total: TOTAL, page, per_page: PER_PAGE };
}

function summary(id: number): ArticleSummary {
  return {
    id,
    title: `記事 ${id}: 副題`,
    excerpt: "書き出し",
    author: "Sato",
    category: "Backend",
    published_at: "2025-09-20T00:00:00Z",
  };
}

function detail(id: number): ArticleDetail {
  return {
    ...summary(id),
    content: `記事 ${id} の**本文**`,
    created_at: "2025-09-20T00:00:00Z",
    updated_at: "2025-09-20T00:00:00Z",
    version: 1,
  };
}

/** 2 番の記事は、一覧の 2 ページ目にある 5 番と 6 番につながる。ほかは、7 番だけにつながる */
const relatedOf = (id: number) => ({
  similar: [{ article: summary(id === 2 ? 5 : 7), same_content: 0, similarity: 0.9 }],
  same_content: id === 2 ? [summary(6)] : [],
  same_content_total: id === 2 ? 1 : 0,
  pending: 0,
});

/** 1 番と 2 番だけが、質問に近い */
const ranking = semanticResults({
  titles: ["記事 1: 副題", "記事 2: 副題", "記事 3: 副題"],
  total: TOTAL,
  near: { count: 2, threshold: 0.4 },
});

/** 記事が消された後の返事 */
const gone = () =>
  Response.json(
    {
      type: "/problems/article-not-found",
      title: "記事が見つかりません",
      status: 404,
      detail: "削除されたか、URL が間違っています。",
      errors: [],
    },
    { status: 404 },
  );

const fetchArticle = vi.fn<(id: number) => Response | Promise<Response>>();
const fetchPage = vi.fn<(page: number) => Response | Promise<Response>>();
const search = vi.fn<() => Response>();

beforeEach(() => {
  fetchArticle.mockImplementation((id) => Response.json(detail(id)));
  fetchPage.mockImplementation((page) => Response.json(listPage(page)));
  search.mockImplementation(() => Response.json(ranking));
  vi.stubGlobal("fetch", async ({ url }: Request) => {
    const { pathname, searchParams } = new URL(url);
    if (pathname.endsWith("/facets")) {
      return Response.json({ categories: [], authors: [], years: [] });
    }
    if (pathname.endsWith("/search/semantic")) return search();
    const [, id, rest] = /\/articles\/(\d+)(\/related)?$/.exec(pathname) ?? [];
    if (rest) return Response.json(relatedOf(Number(id)));
    if (id) return fetchArticle(Number(id));
    return fetchPage(Number(searchParams.get("page")));
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const onReturn = vi.fn<() => boolean>(() => false);

function renderReader(id: number, changes: Partial<Conditions> = {}, preview = false) {
  const reader = (id: number) => (
    <Reader
      id={id}
      preview={preview}
      leading={false}
      conditions={{ ...parseConditions({}), ...changes, article: preview ? undefined : id }}
      onReturn={onReturn}
    />
  );
  const { rerender } = renderInApp(reader(id));
  return { move: (id: number) => rerender(reader(id)) };
}

const link = (name: string) => screen.queryByRole("link", { name });

describe("Reader", () => {
  it("本文が届くまでは、一覧で分かっていることを先に見せる", async () => {
    const answer = deferred<Response>();
    fetchArticle.mockReturnValueOnce(answer.promise);
    renderReader(2);

    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent("記事 2: 副題");
    expect(screen.getByText("本文を読み込んでいます…")).toBeVisible();

    answer.resolve(Response.json(detail(2)));
    expect(await screen.findByText("本文")).toBeVisible();
    expect(screen.queryByText("本文を読み込んでいます…")).not.toBeInTheDocument();
  });

  it("編集してある記事には、最後に更新した日も出す", async () => {
    fetchArticle.mockImplementation((id) =>
      Response.json({ ...detail(id), updated_at: "2026-01-31T15:00:00Z", version: id }),
    );
    const { move } = renderReader(2);
    expect(await screen.findByText("2026/2/1")).toBeVisible();

    move(1);
    await waitFor(() => expect(screen.queryByText("2026/2/1")).not.toBeInTheDocument());
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("記事 1");
  });

  it("次の記事が届くまでは、今の記事を残す", async () => {
    const answer = deferred<Response>();
    const { move } = renderReader(2);
    const title = await screen.findByRole("heading", { level: 1 });
    await screen.findByText("本文");

    fetchArticle.mockReturnValueOnce(answer.promise);
    move(3);
    expect(title).toHaveTextContent("記事 2: 副題");
    expect(screen.getByText("本文")).toBeVisible();

    answer.resolve(Response.json(detail(3)));
    await waitFor(() => expect(title).toHaveTextContent("記事 3: 副題"));
    expect(screen.getByText("本文").parentElement).toHaveTextContent("記事 3 の本文");
  });

  it("次の記事を長く待つときは、待っていることを、届くまで伝える", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const answer = deferred<Response>();
    const { move } = renderReader(2);
    await screen.findByText("本文");

    fetchArticle.mockReturnValueOnce(answer.promise);
    move(3);
    await act(() => vi.advanceTimersByTimeAsync(PATIENCE_MS));
    const waiting = screen.getByText("記事を読み込んでいます…");
    expect(waiting).toBeVisible();

    answer.resolve(Response.json(detail(3)));
    await waitFor(() => expect(waiting).not.toBeInTheDocument());
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("記事 3: 副題");
  });

  it("削除を確かめている間に「戻る」などでほかの記事へ移ったら、前の記事を消す枠は閉じる", async () => {
    const { move } = renderReader(2);
    const start = await screen.findByRole("button", { name: "この記事を削除" });
    act(() => start.click());
    expect(screen.getByRole("dialog")).toHaveTextContent("記事 2: 副題");

    move(3);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(); // 次の記事が届くのを待たない
    await screen.findByRole("heading", { level: 1, name: /^記事 3/ });
    act(() => screen.getByRole("button", { name: "この記事を削除" }).click());
    expect(screen.getByRole("dialog")).toHaveTextContent("記事 3: 副題");
  });

  it.each([
    ["一覧", 3],
    ["内容の近い記事", 5],
    ["同じ内容の記事", 6],
  ])(
    "%sから次の記事を選ぶと、本文が届くかどうかを待たずに、その題名で読み上げる",
    async (_, id) => {
      const { move } = renderReader(2);
      await screen.findByRole("link", { name: /^記事 5/ });
      await screen.findByText("2 / 8");
      const reader = screen.getByRole("article");
      expect(reader).toHaveAccessibleName("記事 2: 副題");

      const content = deferred<Response>();
      fetchArticle.mockReturnValueOnce(content.promise);
      move(id);
      expect(reader).toHaveAccessibleName(`記事 ${id}: 副題`);
      expect(document.title).toBe(`記事 ${id}: 副題 | TechInsight`);
      expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("記事 2: 副題");

      // 関連する記事だけが先に入れ替わっても、本文を受け取れなくても、変わらない
      await screen.findByRole("link", { name: /^記事 7/ });
      expect(reader).toHaveAccessibleName(`記事 ${id}: 副題`);
      content.resolve(Response.error());
      await screen.findByRole("alert");
      expect(reader).toHaveAccessibleName(`記事 ${id}: 副題`);
    },
  );

  it("前もって題名の分からない記事へ移ると、届くまでは、前の題名でなく「記事」と読み上げる", async () => {
    const { move } = renderReader(2);
    await screen.findByRole("link", { name: /^記事 5/ });
    const reader = screen.getByRole("article");

    move(99);
    expect(reader).toHaveAccessibleName("記事");
    await waitFor(() => expect(reader).toHaveAccessibleName("記事 99: 副題"));
  });

  it("一覧の条件を残したまま、前後の記事へ移れる", async () => {
    renderReader(5, { category: "Backend", sort: "oldest", page: 2 });

    expect(await screen.findByText("5 / 8")).toBeVisible();
    const query = "?category=Backend&sort=oldest&page=2";
    expect(link("前の記事")).toHaveAttribute("href", `/articles/4${query}`);
    expect(link("次の記事")).toHaveAttribute("href", `/articles/6${query}`);
    expect(link("一覧に戻る")).toHaveAttribute("href", `/articles${query}`);
  });

  it("質問に近い記事を読んでいれば、近い記事の何件目かを伝える", async () => {
    const { move } = renderReader(2, { q: "止めたくない" });
    const spot = (await screen.findByText("2 / 2")).parentElement;
    expect(spot).toHaveTextContent(/^近い記事 2 \/ 2/);
    expect(spot).toHaveTextContent(/2 件のうち 2 件目、記事 2: 副題$/);

    move(3);
    expect(spot).toHaveTextContent(/^離れた記事 3 \/ 8/);
    expect(spot).toHaveTextContent(/全体の 8 件のうち 3 件目、記事 3: 副題$/);
  });

  it("近いと言い切れない記事なら、「やや近い記事」の何件目かを伝える", async () => {
    const near = { ...ranking.near, strong: false };
    search.mockImplementation(() => Response.json({ ...ranking, near }));
    renderReader(2, { q: "止めたくない" });

    const spot = (await screen.findByText("2 / 2")).parentElement;
    expect(spot).toHaveTextContent(/^やや近い記事 2 \/ 2/);
  });

  it("質問に、いちばん近い記事なら、そう伝える", async () => {
    renderReader(1, { q: "止めたくない" });

    const spot = await screen.findByText(/^いちばん近い記事/);
    expect(spot).toHaveTextContent(/2 件のうち 1 件目、記事 1: 副題$/);
  });

  it("選ぶ前に見せる記事は、画面の題名にも、タブの名前にもしない", async () => {
    document.title = "一覧";
    renderReader(1, {}, true);

    await screen.findByText("本文");
    const [title] = screen.getAllByRole("heading", { level: 2 });
    expect(title).toHaveTextContent("記事 1: 副題");
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
    expect(document.title).toBe("一覧");
  });

  it("一覧と並んでいれば、記事を開いたまま戻り、並んでいなければ、一覧の URL に移る", async () => {
    window.history.replaceState(null, "", "/articles/2");
    renderReader(2);
    await screen.findByText("本文");

    onReturn.mockReturnValueOnce(true);
    act(() => link("一覧に戻る")!.click());
    expect(window.location.pathname).toBe("/articles/2");

    act(() => link("一覧に戻る")!.click());
    expect(window.location.pathname).toBe("/articles");
  });

  it("ページの端からは、隣のページの記事へ移れる", async () => {
    const { move } = renderReader(4, { page: 2 });
    await waitFor(() => expect(link("前の記事")).toHaveAttribute("href", "/articles/3"));

    move(6);
    await waitFor(() => expect(link("次の記事")).toHaveAttribute("href", "/articles/7?page=3"));
  });

  it("隣のページを受け取れなければ、受け取れるまで尋ね直す", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.spyOn(console, "error").mockImplementation(() => {});
    let down = true;
    fetchPage.mockImplementation((page) => {
      if (page !== 2 && down) throw new Error("offline");
      return Response.json(listPage(page));
    });
    const { move } = renderReader(6, { page: 2 });
    expect(await screen.findByText("6 / 8")).toBeVisible();
    expect(link("次の記事")).not.toBeInTheDocument();

    down = false;
    await vi.advanceTimersByTimeAsync(3_000);
    await waitFor(() => expect(link("次の記事")).toHaveAttribute("href", "/articles/7?page=3"));

    down = true;
    move(4);
    expect(await screen.findByText("4 / 8")).toBeVisible();
    expect(link("前の記事")).not.toBeInTheDocument();
    down = false;
    await vi.advanceTimersByTimeAsync(3_000);
    await waitFor(() => expect(link("前の記事")).toHaveAttribute("href", "/articles/3"));
  });

  it("一覧の最初と最後の記事からは、その先へ移るリンクを出さない", async () => {
    renderReader(1);
    expect(await screen.findByText("1 / 8")).toBeVisible();
    expect(link("前の記事")).not.toBeInTheDocument();
    expect(link("次の記事")).toHaveAttribute("href", "/articles/2");
  });

  it("横の一覧にない記事も読める。前後の記事はないので、移るリンクを出さない", async () => {
    renderReader(8);

    expect(await screen.findByText("本文")).toBeVisible();
    expect(link("前の記事")).not.toBeInTheDocument();
    expect(link("次の記事")).not.toBeInTheDocument();
    expect(link("一覧に戻る")).toBeVisible();
  });

  it("受け取れなければ、理由を伝えて、やり直せるようにする", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    fetchArticle.mockRejectedValueOnce(new Error("offline"));
    renderReader(2);

    const retry = await screen.findByRole("button", { name: "もう一度試す" });
    expect(screen.getByRole("alert")).toHaveTextContent("API から返事がありません");
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
    retry.click();
    expect(await screen.findByText("本文")).toBeVisible();
  });

  it("消された記事なら、やり直しても同じなので、伝えるだけにする", async () => {
    const log = vi.spyOn(console, "error");
    fetchArticle.mockImplementation(gone);
    renderReader(2);

    expect(await screen.findByRole("alert")).toHaveTextContent("記事が見つかりません");
    expect(screen.queryByRole("button", { name: "もう一度試す" })).not.toBeInTheDocument();
    expect(link("一覧に戻る")).toBeVisible();
    expect(log).not.toHaveBeenCalled(); // 障害ではないので、記録も残さない
  });

  describe("削除の返事がなければ、理由を読み終えて枠を閉じたときに、記事があるかを尋ね直す", () => {
    /** 枠を開いて「削除する」を押し、返事がないと分かったところまで進めて、枠を閉じる。 */
    async function deleteUnanswered(later: () => Response) {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      renderReader(2);
      const start = await screen.findByRole("button", { name: "この記事を削除" });
      start.click();
      act(() => vi.advanceTimersByTime(700)); // 「削除する」を受け付けるまで待つ

      fetchArticle
        .mockRejectedValueOnce(new TypeError("Failed to fetch"))
        .mockImplementation(later);
      const frame = screen.getByRole<HTMLDialogElement>("dialog");
      act(() => within(frame).getByRole("button", { name: "削除する" }).click());
      expect(await within(frame).findByRole("alert")).toHaveTextContent("分かりません");
      await act(() => vi.advanceTimersByTimeAsync(100));
      expect(fetchArticle).toHaveBeenCalledTimes(2); // 先に尋ね直すと、読んでいる間に、枠がなくなることがある

      act(() => {
        frame.close();
        start.focus(); // 枠を閉じると、ブラウザーが、開いたボタンに現在地を戻す
      });
      await act(() => vi.advanceTimersByTimeAsync(100));
      expect(fetchArticle).toHaveBeenCalledTimes(3); // 続けて尋ねると、その間、消えた記事が見え続ける
      return start;
    }

    it("消えていたら、ないことを伝える。押したボタンがなくなっても、現在地を失わない", async () => {
      await deleteUnanswered(gone);

      expect(screen.getByRole("alert")).toHaveTextContent("記事が見つかりません");
      expect(screen.queryByText("本文")).not.toBeInTheDocument();
      expect(screen.getByRole("article")).toHaveFocus();
    });

    it("残っていたら、押したボタンから続けられる", async () => {
      const start = await deleteUnanswered(() => Response.json(detail(2)));

      expect(screen.getByText("本文")).toBeVisible();
      expect(start).toHaveFocus();
    });
  });
});
