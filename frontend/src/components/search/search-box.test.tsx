import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { articleIn, parseConditions } from "@/lib/conditions";
import { renderInApp } from "@/test/render";
import { SearchBox } from "./search-box";

afterEach(() => window.history.replaceState(null, "", "/"));

const input = () => screen.getByRole("searchbox", { name: "解決したいこと" });
const mode = (name: "意味" | "キーワード") => screen.getByRole("radio", { name });

function renderBox(url: string, { compact = false } = {}) {
  const onAsk = vi.fn<() => void>();
  const box = () => {
    const { pathname, search } = window.location;
    return (
      <SearchBox
        conditions={{
          ...parseConditions(Object.fromEntries(new URLSearchParams(search))),
          article: articleIn(pathname),
        }}
        compact={compact}
        onAsk={onAsk}
        onReturn={() => {}}
      />
    );
  };
  window.history.replaceState(null, "", url);
  const { rerender } = renderInApp(box());

  /** URL を変えて、実際の画面と同じように描き直す。 */
  function open(url: string) {
    window.history.pushState(null, "", url);
    rerender(box());
  }
  return { onAsk, open };
}

const query = () => decodeURIComponent(window.location.search);

describe("SearchBox", () => {
  it.each(["", "&mode=keyword"])(
    "Enter キーで探すと、探し方（%s）と絞り込みを残して、最初のページを開く",
    async (mode) => {
      const { onAsk } = renderBox(`/?category=Backend&year=2025&sort=oldest&page=3${mode}`);

      await userEvent.type(input(), " 検索が遅い {Enter}");

      expect(query()).toBe(`?q=検索が遅い${mode}&category=Backend&year=2025`);
      expect(onAsk).toHaveBeenCalledOnce();
    },
  );

  it("記事を読みながら探すと、記事は開いたままで、横の一覧だけが変わる", async () => {
    renderBox("/articles/940?page=2");

    await userEvent.type(input(), "検索が遅い{Enter}");

    expect(window.location.pathname).toBe("/articles/940");
    expect(query()).toBe("?q=検索が遅い");
    // JavaScript が動く前に送っても、同じところに移る
    expect(screen.getByRole("search")).toHaveAttribute("action", "/articles/940");
  });

  it("探し方を選ぶと、欄にあるものを、絞り込みを残してすぐに探す", async () => {
    const { onAsk } = renderBox("/?category=Backend&page=2");
    await userEvent.type(input(), "Redis cluster");

    await userEvent.click(mode("キーワード"));

    expect(query()).toBe("?q=Redis+cluster&mode=keyword&category=Backend");
    // 続けて選び直せる
    expect(mode("キーワード")).toHaveFocus();
    expect(onAsk).not.toHaveBeenCalled();
  });

  it("何も書かずに探し方を選ぶと、並んでいる記事はそのままで、書き方と、何が見つかるかの説明が変わる", async () => {
    const { open } = renderBox("/?category=Backend&sort=oldest&page=3");
    expect(input()).toHaveAttribute("placeholder", "困っていることを、文章で書く");
    expect(screen.getByText("言葉が違っても、内容の近い記事が見つかります。")).toBeVisible();

    await userEvent.click(mode("キーワード"));
    open(window.location.href);

    expect(query()).toBe("?mode=keyword&category=Backend&sort=oldest&page=3");
    expect(input()).toHaveAttribute("placeholder", "記事に含まれる語を書く");
    expect(screen.getByText("書いた語を、すべて含む記事が見つかります。")).toBeVisible();
  });

  it("探した記事が並んでいる間は、探し方の説明を出さない", () => {
    renderBox("/?q=Redis", { compact: true });

    expect(screen.queryByText(/見つかります。$/)).not.toBeInTheDocument();
  });

  it("質問を消して探し方を選ぶと、最初のページから一覧を見せる", async () => {
    renderBox("/?q=Redis&page=2");

    await userEvent.clear(input());
    await userEvent.click(mode("キーワード"));

    expect(query()).toBe("?mode=keyword");
  });

  it("「戻る」で前の探し方に戻ったあとも、もう一度選べる", async () => {
    const { open } = renderBox("/?q=Redis");
    await userEvent.click(mode("キーワード"));
    open("/?q=Redis&mode=keyword");
    expect(mode("キーワード")).toBeChecked();

    open("/?q=Redis");
    expect(mode("意味")).toBeChecked();
    await userEvent.click(mode("キーワード"));

    expect(query()).toBe("?q=Redis&mode=keyword");
  });

  it("何も書かずに押したら、書く欄に戻す", async () => {
    const { onAsk } = renderBox("/");

    await userEvent.type(input(), "  ");
    await userEvent.click(screen.getByRole("button", { name: "探す" }));

    expect(window.location.search).toBe("");
    expect(onAsk).not.toHaveBeenCalled();
    expect(input()).toHaveFocus();
  });

  it("長すぎる文を貼り付けたら、入りきらないことを伝える", async () => {
    renderBox("/");
    await userEvent.click(input());

    await userEvent.paste("あ".repeat(300));
    expect(input()).toHaveValue("あ".repeat(200));
    expect(screen.getByText("200 文字まで書けます。続きは入りません。")).toBeVisible();

    await userEvent.keyboard("{Backspace}");
    expect(screen.queryByText(/文字まで書けます/)).not.toBeInTheDocument();

    await userEvent.keyboard("あ");
    expect(screen.getByText(/文字まで書けます/)).toBeVisible();
  });

  it("質問が変わったら、入りきらないことを伝えるのをやめ、元の画面に戻っても伝えない", async () => {
    const { open } = renderBox("/");
    await userEvent.click(input());
    await userEvent.paste("あ".repeat(300));

    open(`/?q=${"あ".repeat(200)}`);
    expect(screen.queryByText(/文字まで書けます/)).not.toBeInTheDocument();
    open("/");
    expect(screen.queryByText(/文字まで書けます/)).not.toBeInTheDocument();
  });

  it("質問を消して押すと、絞り込みを残して一覧に戻る", async () => {
    renderBox("/?q=検索が遅い&category=Backend");

    await userEvent.clear(input());
    await userEvent.keyboard("{Enter}");

    expect(query()).toBe("?category=Backend");
  });

  it("× を押すと、探し方と絞り込みを残して一覧に戻り、続けて書ける", async () => {
    const { open } = renderBox("/?q=検索が遅い&mode=keyword&category=Backend");

    await userEvent.click(screen.getByRole("link", { name: "質問を消して、一覧に戻る" }));
    open(window.location.href);

    expect(query()).toBe("?mode=keyword&category=Backend");
    expect(input()).toHaveValue("");
    expect(input()).toHaveFocus();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("「戻る」などで質問が変わったら、書いてあるものも合わせる", async () => {
    const { open } = renderBox("/?q=検索が遅い");
    await userEvent.type(input(), "ので直したい");

    open("/?q=安全に作りたい");

    expect(input()).toHaveValue("安全に作りたい");
  });

  it("探した直後や、× を押した直後に書いたものは、画面が変わっても消えない", async () => {
    const { open } = renderBox("/");
    await userEvent.type(input(), " Redis {Enter}");
    expect(input()).toHaveValue("Redis"); // 探したものと同じになる
    await userEvent.type(input(), " cluster");
    open(window.location.href);
    expect(input()).toHaveValue("Redis cluster");

    await userEvent.click(screen.getByRole("link", { name: "質問を消して、一覧に戻る" }));
    await userEvent.type(input(), "検索が遅い");
    open(window.location.href);
    expect(input()).toHaveValue("検索が遅い");

    await userEvent.click(mode("キーワード"));
    await userEvent.type(input(), "ので直したい");
    open(window.location.href);
    expect(input()).toHaveValue("検索が遅いので直したい");
    expect(mode("キーワード")).toBeChecked();
  });

  it("質問がそのままなら、書きかけのものを消さない", async () => {
    const { open } = renderBox("/");
    await userEvent.type(input(), "書きかけ");

    open("/?category=Backend");

    expect(input()).toHaveValue("書きかけ");
  });

  it("JavaScript が動く前に送っても、探し方と絞り込みが残る", () => {
    renderBox("/?q=検索が遅い&mode=keyword&category=Backend&author=Sato&year=2025&page=2");

    expect(screen.getByRole("search")).toHaveAttribute("action", "/");
    expect(screen.getByRole("search")).toHaveFormValues({
      q: "検索が遅い",
      mode: "keyword",
      category: "Backend",
      author: "Sato",
      year: "2025",
    });
  });
});
