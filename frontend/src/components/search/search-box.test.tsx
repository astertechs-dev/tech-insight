import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { articleIn, parseConditions } from "@/lib/conditions";
import { renderInApp } from "@/test/render";
import { SearchBox, type SearchBoxProps } from "./search-box";

afterEach(() => window.history.replaceState(null, "", "/"));

const input = () => screen.getByRole("searchbox", { name: "解決したいこと" });
const mode = (name: "意味で探す" | "キーワード") => screen.getByRole("radio", { name });

function renderBox(url: string, { compact = false, missed }: Partial<SearchBoxProps> = {}) {
  const onAsk = vi.fn<() => void>();
  const box = (missed?: string) => {
    const { pathname, search } = window.location;
    const conditions = parseConditions(Object.fromEntries(new URLSearchParams(search)));
    return (
      <SearchBox
        conditions={{ ...conditions, article: articleIn(pathname) }}
        compact={compact}
        missed={missed}
        onAsk={onAsk}
      />
    );
  };
  window.history.replaceState(null, "", url);
  const { rerender, unmount } = renderInApp(box(missed));

  /** URL を変えて、実際の画面と同じように描き直す。 */
  function open(url: string, missed?: string) {
    window.history.pushState(null, "", url);
    rerender(box(missed));
  }
  return { onAsk, open, unmount };
}

const place = () => decodeURIComponent(window.location.pathname + window.location.search);

describe("SearchBox", () => {
  it("Enter キーで探すと、選んだ探し方で答えを開き、届くまで質問を見せておく", async () => {
    const { onAsk } = renderBox("/?mode=keyword");

    await userEvent.type(input(), " Redis {Enter}");

    expect(place()).toBe("/?q=Redis&mode=keyword");
    expect(onAsk).toHaveBeenCalledOnce();
    expect(input()).toHaveValue(" Redis ");
  });

  it("探し方を選ぶと、書きかけのものを残したまま、書き方の案内が変わる", async () => {
    const { onAsk, open } = renderBox("/");
    expect(input()).toHaveAttribute("placeholder", "困っていることを、文章で書く");
    await userEvent.type(input(), "Redis cluster");

    await userEvent.click(mode("キーワード"));
    open(window.location.href);

    expect(place()).toBe("/?mode=keyword");
    expect(input()).toHaveAttribute("placeholder", "記事に含まれる語を書く");
    expect(input()).toHaveValue("Redis cluster");
    expect(mode("キーワード")).toHaveFocus(); // 続けて選び直せる
    expect(onAsk).not.toHaveBeenCalled();
  });

  it("「戻る」で前の探し方に戻ったあとも、もう一度選べる", async () => {
    const { open } = renderBox("/");
    await userEvent.click(mode("キーワード"));
    open("/?mode=keyword");
    expect(mode("キーワード")).toBeChecked();

    open("/");
    expect(mode("意味で探す")).toBeChecked();
    await userEvent.click(mode("キーワード"));

    expect(place()).toBe("/?mode=keyword");
  });

  it.each([false, true])("何も書かずに押したら、書く欄に戻す（一覧の下: %s）", async (compact) => {
    const { onAsk } = renderBox("/", { compact });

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

    await userEvent.keyboard("あ{Enter}");
    expect(screen.queryByText(/文字まで書けます/)).not.toBeInTheDocument();
  });

  it("変換している間に、書ける長さを超えても、入りきらないことを伝え続ける", () => {
    renderBox("/");

    // 確定するまでは、ブラウザーも切り捨てない
    fireEvent.input(input(), { target: { value: "あ".repeat(203) } });

    expect(screen.getByText("200 文字まで書けます。続きは入りません。")).toBeVisible();
  });

  it("書ける長さに近づいたら、あと何文字書けるかを見せる。読み上げるのは、書けなくなったときだけにする", async () => {
    renderBox("/");
    const spoken = screen.getByRole("search").querySelector("[aria-live]");
    await userEvent.click(input());

    await userEvent.paste("あ".repeat(159));
    expect(screen.queryByText(/文字書けます/)).not.toBeInTheDocument();
    await userEvent.keyboard("い");
    expect(screen.getByText("あと 40 文字書けます。")).toBeVisible();
    expect(spoken).toBeEmptyDOMElement();

    await userEvent.paste("う".repeat(40));
    expect(spoken).toHaveTextContent("続きは入りません。");
    expect(screen.queryByText(/^あと/)).not.toBeInTheDocument();
  });

  describe("一覧の下に留める欄", () => {
    it.each(["", "&mode=keyword"])(
      "続けて尋ねると、探し方（%s）と絞り込みを残して、開いていた記事を閉じ、欄を空にする",
      async (mode) => {
        const { onAsk } = renderBox(
          `/articles/940?q=前の質問${mode}&category=Backend&year=2025&page=3`,
          { compact: true },
        );
        expect(input()).toHaveValue("");

        await userEvent.type(input(), " 検索が遅い {Enter}");

        expect(place()).toBe(`/?q=検索が遅い${mode}&category=Backend&year=2025`);
        expect(onAsk).toHaveBeenCalledOnce();
        expect(input()).toHaveValue("");
      },
    );

    describe("キーワードで見つからなかったとき", () => {
      const missed = "サービスを止めたくない";
      const url = `/?q=${missed}&mode=keyword`;

      it("書いた文を、語に直して送れるように、欄に入れておく", async () => {
        renderBox(url, { compact: true, missed });
        expect(input()).toHaveValue(missed);

        await userEvent.type(input(), "{Enter}");
        expect(input()).toHaveValue(missed); // 直さずに送っても、同じ答えになるので、まだ直せる

        await userEvent.clear(input());
        await userEvent.type(input(), "サービス 停止{Enter}");
        expect(place()).toBe("/?q=サービス+停止&mode=keyword");
        expect(input()).toHaveValue("");
      });

      it("ほかの答えに移ったら、続けて尋ねられるように、空に戻す", () => {
        const { open } = renderBox(url, { compact: true, missed });

        open(`/?q=${missed}`);

        expect(input()).toHaveValue("");
      });

      it("ほかの画面へ移るときも、片付けで失敗しない", () => {
        const { unmount } = renderBox(url, { compact: true, missed });
        expect(input()).toHaveValue(missed);

        expect(unmount).not.toThrow();
      });

      it("次の質問を書き始めていたら、消さない", async () => {
        const { open } = renderBox("/", { compact: true });
        await userEvent.type(input(), "Redis");

        open(url, missed);
        open(`/?q=${missed}`);

        expect(input()).toHaveValue("Redis");
      });

      it("次の質問を書こうと、欄を押してあれば、何も入れない", async () => {
        const { open } = renderBox("/", { compact: true });
        await userEvent.click(input());

        open(url, missed);
        await userEvent.keyboard("Redis");

        expect(input()).toHaveValue("Redis");
      });

      it("空白を足しただけで、ほかの答えに移っても、空に戻す", async () => {
        const { open } = renderBox(url, { compact: true, missed });

        await userEvent.type(input(), "  {Enter}");
        open(`/?q=${missed}`);

        expect(input()).toHaveValue("");
      });

      it("書ける長さいっぱいの文なら、空白も足せないので、これ以上は入らないことを伝える", async () => {
        const long = "あ".repeat(200);
        const { open } = renderBox(`/?q=${long}&mode=keyword`, { compact: true, missed: long });
        expect(screen.getByText("200 文字まで書けます。続きは入りません。")).toBeVisible();
        await userEvent.type(input(), "{Enter}"); // 直さずに送っても、同じ答えになる
        expect(screen.getByText("200 文字まで書けます。続きは入りません。")).toBeVisible();

        open(`/?q=${long}`);

        expect(screen.queryByText(/文字まで書けます/)).not.toBeInTheDocument();
      });
    });

    it("質問したあとは、続けて尋ねられることを伝える", () => {
      renderBox("/?q=検索が遅い", { compact: true });
      expect(input()).toHaveAttribute("placeholder", "続けて尋ねる");
    });

    it("JavaScript が動く前に送っても、探し方と絞り込みが残る", () => {
      renderBox(
        "/articles/940?q=Redis&mode=keyword&category=Backend&author=Sato&year=2025&page=2",
        {
          compact: true,
        },
      );

      expect(screen.getByRole("search")).toHaveAttribute("action", "/");
      expect(screen.getByRole("search")).toHaveFormValues({
        ...{ q: "", mode: "keyword", category: "Backend", author: "Sato", year: "2025" },
      });
    });
  });
});
