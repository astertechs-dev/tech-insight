import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test } from "vitest";
import { Markdown } from "./markdown";

const show = (...lines: string[]) => render(<Markdown text={lines.join("\n")} />);
const headings = () =>
  screen.getAllByRole("heading").map(({ tagName, textContent }) => [tagName, textContent]);

test("見出しは、いちばん大きいものが h2 になるようにずれる", () => {
  show("# 手順", "## 準備", "### 確認", "# 戻し方");

  expect(headings()).toEqual([
    ["H2", "手順"],
    ["H3", "準備"],
    ["H4", "確認"],
    ["H2", "戻し方"],
  ]);
});

test("小さい見出しから始まる文章でも、h2 から始まる", () => {
  show("### 準備", "###### 補足");

  expect(headings()).toEqual([
    ["H2", "準備"],
    ["H5", "補足"],
  ]);
});

test("1 つの改行も、改行として見せる", () => {
  const { container } = show("1 行目", "2 行目");

  expect(container.querySelectorAll("p")).toHaveLength(1);
  expect(container.querySelectorAll("p > br")).toHaveLength(1);
});

test("書かれた HTML は、動かさずに文字として見せる", () => {
  const { container } = show('<img src="x" onerror="alert(1)">', "", "<b>太字</b>");

  expect(container.querySelector("img, b")).toBeNull();
  expect(container).toHaveTextContent('<img src="x" onerror="alert(1)">');
});

test("プログラムを動かすリンクは、行き先を外す", () => {
  show("[押す](javascript:alert(1)) [資料](https://example.com/)");

  expect(screen.getByText("押す")).toHaveAttribute("href", "");
  expect(screen.getByRole("link", { name: "資料" })).toHaveAttribute(
    "href",
    "https://example.com/",
  );
});

test("コードは、色分けしても、書かれたとおりに見せる", async () => {
  const code = "replicas: 3 # 台数\n\n  indented: <tag>";
  show("```yaml", code, "```");

  const block = screen.getByRole("group", { name: "コード（yaml）" });
  expect(await within(block).findByText("replicas:")).toHaveClass("hljs-attr");
  expect(block.textContent).toBe(code);
});

test("色分けできない言語のコードも、そのまま見せる", async () => {
  show("```mermaid", "graph LR", "```");

  const block = await screen.findByRole("group", { name: "コード（mermaid）" });
  expect(block.textContent).toBe("graph LR");
});

test("言語の後ろに書いたファイル名を、コードの名前にする", async () => {
  show("```ts:src/app.ts", "const port = 3000;", "```");

  const block = screen.getByRole("group", { name: "コード（src/app.ts）" });
  expect(await within(block).findByText("const")).toHaveClass("hljs-keyword");
});

test("言語を書いていないコードも、そのまま見せる", () => {
  show("```", "NAME   READY", "web    1/1", "```");

  expect(screen.getByRole("group", { name: "コード" }).textContent).toBe(
    "NAME   READY\nweb    1/1",
  );
});

test("表は、キーボードでも横に送れる枠に入れる", () => {
  show("| 方式 | 時間 |", "| --- | ---: |", "| ローリング | 5 分 |");

  const frame = screen.getByRole("group", { name: "表" });
  expect(frame).toHaveAttribute("tabindex", "0");
  expect(within(frame).getByRole("columnheader", { name: "方式" })).toBeVisible();
  expect(within(frame).getByRole("cell", { name: "5 分" })).toHaveStyle({ textAlign: "right" });
});

test("やることの一覧は、済んだかどうかを読み上げで伝える", () => {
  show("- [x] 準備", "- [ ] 公開");

  const [done, todo] = screen.getAllByRole("listitem");
  expect(within(done!).getByRole("img", { name: "済み" })).toBeVisible();
  expect(within(todo!).getByRole("img", { name: "未完了" })).toBeVisible();
});

test("英語の記事では、本文を英語、部品の呼び名を日本語の発音で読み上げられるようにする", () => {
  show("```sh", "make up", "```", "", "| Plan |", "| --- |", "| Rolling |");
  show("- [x] Test", "", "See the note[^1].", "", "[^1]: A book");
  const languageOf = (element: HTMLElement) => element.closest("[lang]")?.getAttribute("lang");

  expect(languageOf(screen.getByText(/^See the note/))).toBe("en");
  expect(languageOf(screen.getByRole("cell", { name: "Rolling" }))).toBe("en");
  for (const part of [
    screen.getByRole("group", { name: "コード（sh）" }),
    screen.getByRole("button", { name: "コードをコピー" }),
    screen.getByRole("group", { name: "表" }),
    screen.getByRole("img", { name: "済み" }),
    screen.getByRole("heading", { name: "脚注" }),
    screen.getByRole("link", { name: "脚注 1 の付いたところに戻る" }),
  ]) {
    expect(languageOf(part)).toBe("ja");
  }
});

test("セルの足りない行を、空のセルで埋めない。寄せる向きは、見出しの行に合わせる", () => {
  show("| 名前 | 台数 | 備考 |", "| --- | ---: | --- |", "| web | 3 |");

  const cells = within(screen.getAllByRole("row")[1]!).getAllByRole("cell");
  expect(cells.map((cell) => [cell.textContent, cell.style.textAlign])).toEqual([
    ["web", ""],
    ["3", "right"],
  ]);
});

test("段落や箇条書きなどに、元の文章の何行目にあたるかを付ける", () => {
  show("# 題", "", "1 行目", "2 行目", "", "- 項目", "", "```", "a", "```");
  show("| 列 |", "| --- |", "| 値 |", "", "> 引用");

  const lines = [...document.querySelectorAll<HTMLElement>("[data-first-line]")].map(
    ({ tagName, dataset }) => `${tagName} ${dataset.firstLine}-${dataset.lastLine}`,
  );
  expect(lines).toEqual([
    ...["H2 1-1", "P 3-4", "LI 6-6", "PRE 8-10"],
    ...["TR 1-1", "TR 3-3", "BLOCKQUOTE 5-5", "P 5-5"],
  ]);
});

test("目次から、本文の見出しへ移れる。URL は変えない", async () => {
  const user = userEvent.setup();
  show("[例](#設定の例) [2 つ目](#戻し方-1) [ない](#ない見出し) [誤り](#%zz)");
  show("## 設定の例", "## 戻し方", "## 戻し方");
  const before = window.location.href;

  await user.click(screen.getByRole("link", { name: "例" }));
  expect(screen.getByRole("heading", { name: "設定の例" })).toHaveFocus();
  await user.click(screen.getByRole("link", { name: "2 つ目" }));
  expect(screen.getAllByRole("heading", { name: "戻し方" })[1]).toHaveFocus();

  await user.click(screen.getByRole("link", { name: "ない" }));
  await user.click(screen.getByRole("link", { name: "誤り" }));
  expect(window.location.href).toBe(before);
});

test("「#」と「#top」のリンクでは、記事の先頭へ移る。top という見出しがあれば、そちらへ移る", async () => {
  const user = userEvent.setup();
  const article = (heading = "") => (
    <article>
      <Markdown text={`[先頭へ](#) [上へ](#top)\n\n${heading}`} />
    </article>
  );
  const { rerender } = render(article());

  await user.click(screen.getByRole("link", { name: "先頭へ" }));
  expect(screen.getByRole("article")).toHaveFocus();
  await user.click(document.body);
  await user.click(screen.getByRole("link", { name: "上へ" }));
  expect(screen.getByRole("article")).toHaveFocus();

  rerender(article("## Top"));
  await user.click(screen.getByRole("link", { name: "上へ" }));
  expect(screen.getByRole("heading", { name: "Top" })).toHaveFocus();
});

test("見出しの id は、画面の部品の id と重ならない", () => {
  show("## reader");

  expect(document.getElementById("reader")).toBeNull();
});

test("同じ脚注を 2 か所に付けたら、戻るリンクを読み上げで区別できる", () => {
  show("一方は止めない[^1]。もう一方は止める[^1]。", "", "[^1]: 出典の本");

  const backs = screen.getAllByRole("link", { name: /に戻る$/ });
  expect(backs.map((link) => link.getAttribute("aria-label"))).toEqual([
    "脚注 1 の付いたところに戻る",
    "脚注 1 の付いたところ（2 か所目）に戻る",
  ]);
});

test("脚注との行き来では、URL を変えない", async () => {
  const user = userEvent.setup();
  show("止めずに出す[^出典]。", "", "[^出典]: 出典の本");
  const before = window.location.href;

  await user.click(screen.getByRole("link", { name: "1" }));
  expect(screen.getByRole("listitem")).toHaveFocus();

  const back = screen.getByRole("link", { name: "脚注 1 の付いたところに戻る" });
  await user.click(back);
  expect(screen.getByRole("link", { name: "1" })).toHaveFocus();
  expect(window.location.href).toBe(before);
});

describe("目次", () => {
  const contents = () => screen.queryByRole("navigation", { name: "目次" });
  /** 1 つの画面に収まらない長さの本文 */
  const long = "説明が続く。".repeat(250);

  test("長い本文なら、始めに、大きいほうから 2 段までの見出しを並べる", () => {
    show("前書き", "# 準備", long, "## `api` を**先に**確かめる", "### 補足", "# 戻し方");

    const links = within(contents()!).getAllByRole("link");
    expect(links.map(({ textContent }) => textContent)).toEqual([
      "準備",
      "api を先に確かめる",
      "戻し方",
    ]);
    // 押すと、`jump` がこの id の見出しへ移る
    expect(links.map((link) => decodeURIComponent(link.getAttribute("href")!).slice(1))).toEqual(
      screen
        .getAllByRole("heading")
        .filter(({ textContent }) => textContent !== "補足")
        .map(({ id }) => id),
    );
  });

  test("HTML のような文字も、見出しのとおりに並べる。文字のない見出しは並べない", () => {
    show(
      "# `<a>` と <Suspense> で待つ",
      long,
      "# Promise<string> を返す",
      "# ![図](/a.png)",
      "# 戻し方",
    );

    const links = within(contents()!).getAllByRole("link");
    expect(links.map(({ textContent }) => textContent)).toEqual([
      "<a> と <Suspense> で待つ",
      "Promise<string> を返す",
      "戻し方",
    ]);
  });

  test.each([
    [
      "引用の中に、もっと大きい見出しがあっても",
      ["> # 引用", "", "## 準備", long, "### 補足", "## 戻し方"],
    ],
    ["段が飛んでいても", ["# 準備", long, "### 補足", "# 戻し方"]],
  ])("%s、並べる見出しの中で、大きいほうから 2 段にする", (_, lines) => {
    show(...lines);

    const items = within(contents()!).getAllByRole("listitem");
    expect(items.map(({ dataset, textContent }) => [dataset.level, textContent])).toEqual([
      ["0", "準備"],
      ["1", "補足"],
      ["0", "戻し方"],
    ]);
  });

  test("脚注の見出しは並べない", () => {
    show("# 準備[^1]", long, "# 手順", "# 戻し方", "", "[^1]: 出典");

    expect(within(contents()!).queryByText("脚注")).toBeNull();
  });

  test.each([
    ["短い本文", ["# 準備", "# 手順", "# 戻し方"]],
    ["見出しが 2 つまでの本文", ["# 準備", long, "# 手順"]],
  ])("%sには付けない", (_, lines) => {
    show(...lines);
    expect(contents()).toBeNull();
  });
});
