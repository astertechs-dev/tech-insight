import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parseConditions } from "@/lib/conditions";
import { renderInApp } from "@/test/render";
import { SearchBox } from "./search-box";

afterEach(() => window.history.replaceState(null, "", "/"));

const input = () => screen.getByRole("searchbox", { name: "解決したいこと" });

function renderBox(url: string) {
  const onAsk = vi.fn<() => void>();
  const box = () => (
    <SearchBox
      conditions={parseConditions(Object.fromEntries(new URLSearchParams(window.location.search)))}
      compact={false}
      onAsk={onAsk}
    />
  );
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
  it("Enter キーで質問すると、絞り込みを残して、近い順の最初のページを開く", async () => {
    const { onAsk } = renderBox("/?category=Backend&year=2025&sort=oldest&page=3");

    await userEvent.type(input(), " 検索が遅い {Enter}");

    expect(query()).toBe("?q=検索が遅い&category=Backend&year=2025");
    expect(onAsk).toHaveBeenCalledOnce();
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

  it("× を押すと、絞り込みを残して一覧に戻り、続けて書ける", async () => {
    const { open } = renderBox("/?q=検索が遅い&category=Backend");

    await userEvent.click(screen.getByRole("link", { name: "質問を消して、一覧に戻る" }));
    open(window.location.href);

    expect(query()).toBe("?category=Backend");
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

  it("質問がそのままなら、書きかけのものを消さない", async () => {
    const { open } = renderBox("/");
    await userEvent.type(input(), "書きかけ");

    open("/?category=Backend");

    expect(input()).toHaveValue("書きかけ");
  });

  it("JavaScript が動く前に送っても、絞り込みが残る", () => {
    renderBox("/?q=検索が遅い&category=Backend&author=Sato&year=2025&page=2");

    expect(screen.getByRole("search")).toHaveAttribute("action", "/");
    expect(screen.getByRole("search")).toHaveFormValues({
      q: "検索が遅い",
      category: "Backend",
      author: "Sato",
      year: "2025",
    });
  });
});
