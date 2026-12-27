import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderInApp } from "@/test/render";
import { FilterMenu } from "./filter-menu";
import type { Option } from "./options";

const options: Option[] = [
  { name: "Ito", count: 1, chosen: false, href: "/?author=Ito" },
  { name: "Sato", count: 2, chosen: true, href: "/" },
];

const summary = () => screen.getByText("著者");
const menu = () => summary().closest("details");

afterEach(() => window.history.replaceState(null, "", "/"));

describe("開いた FilterMenu", () => {
  beforeEach(async () => {
    renderInApp(
      <div tabIndex={-1}>
        <FilterMenu label="著者" options={options} />
        <button>外側</button>
        <p>外側の文</p>
      </div>,
    );
    await userEvent.click(summary());
    expect(menu()).toHaveAttribute("open");
  });

  it("選ぶと閉じて、キーボードで操作している人は、開く前の場所に戻る", async () => {
    await userEvent.click(screen.getByRole("link", { name: /^Ito/ }));

    expect(window.location.search).toBe("?author=Ito");
    expect(menu()).not.toHaveAttribute("open");
    expect(summary()).toHaveFocus();
  });

  it("Esc キーで、選ばずに閉じる", async () => {
    screen.getByRole("link", { name: /^Ito/ }).focus();
    await userEvent.keyboard("{Escape}");

    expect(window.location.search).toBe("");
    expect(menu()).not.toHaveAttribute("open");
    expect(summary()).toHaveFocus();
  });

  it("一覧の余白を押しても閉じず、Esc キーで閉じる", async () => {
    await userEvent.click(screen.getByRole("list"));
    expect(menu()).toHaveAttribute("open");

    await userEvent.keyboard("{Escape}");
    expect(menu()).not.toHaveAttribute("open");
  });

  it("外側を押すと閉じる", async () => {
    await userEvent.click(screen.getByText("外側の文"));

    expect(menu()).not.toHaveAttribute("open");
  });

  it("最後の選択肢から先へ進むと閉じ、現在地はそのまま先へ進む", async () => {
    screen.getByRole("link", { name: /^Sato/ }).focus();
    expect(menu()).toHaveAttribute("open");
    await userEvent.tab();

    expect(menu()).not.toHaveAttribute("open");
    expect(screen.getByRole("button", { name: "外側" })).toHaveFocus();
  });
});

describe("FilterMenu の矢印キー", () => {
  const choice = (name: RegExp) => screen.getByRole("link", { name });
  /** 部品がそのキーを使わなければ、画面のほかの近道が動く */
  const unused = vi.fn<(key: string) => void>();
  const listen = (event: KeyboardEvent) => {
    if (!event.defaultPrevented) unused(event.key);
  };

  beforeEach(() => {
    unused.mockClear();
    window.addEventListener("keydown", listen);
    const more = { name: "Mori", count: 1, chosen: false, href: "/?author=Mori" };
    renderInApp(<FilterMenu label="著者" options={[...options, more]} />);
    summary().focus();
  });
  afterEach(() => window.removeEventListener("keydown", listen));

  it("閉じているときに下を押すと、開いて、選んであるものへ移る", async () => {
    await userEvent.keyboard("{ArrowDown}");

    expect(menu()).toHaveAttribute("open");
    expect(choice(/^Sato/)).toHaveFocus();
  });

  it("上下で 1 つずつ、Home と End で端へ移り、Enter キーで選べる", async () => {
    await userEvent.keyboard("{ArrowDown}{ArrowDown}");
    expect(choice(/^Mori/)).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}"); // 端では、そこに留まる
    expect(choice(/^Mori/)).toHaveFocus();
    await userEvent.keyboard("{Home}");
    expect(choice(/^Ito/)).toHaveFocus();
    await userEvent.keyboard("{End}{ArrowUp}{ArrowUp}");
    expect(choice(/^Ito/)).toHaveFocus();
    expect(unused).not.toHaveBeenCalled();

    await userEvent.keyboard("{Enter}");
    expect(window.location.search).toBe("?author=Ito");
    expect(menu()).not.toHaveAttribute("open");
  });

  it("選んでいる間は、左右のキーで、隣の記事へ移らない", async () => {
    await userEvent.keyboard("{ArrowDown}{ArrowLeft}{ArrowRight}");

    expect(choice(/^Sato/)).toHaveFocus();
    expect(unused).not.toHaveBeenCalled();
  });

  it("選択肢の外では、もともとの働きを残す", async () => {
    await userEvent.keyboard("{Home}{ArrowUp}{ArrowRight}");

    expect(menu()).not.toHaveAttribute("open");
    expect(unused.mock.calls).toEqual([["Home"], ["ArrowUp"], ["ArrowRight"]]);
  });
});

describe("件数を表す棒", () => {
  const widths = (counts: number[]) => {
    const options = counts.map((count, i) => {
      return { name: `${i}`, count, chosen: false, href: `/?author=${i}` };
    });
    const { container } = renderInApp(<FilterMenu label="著者" options={options} />);
    const bars = container.querySelectorAll<HTMLElement>("[style]");
    return [...bars].map((bar) => bar.style.width);
  };

  it("いちばん多いものを端まで伸ばし、ほかはそれに対する割合にする", () => {
    expect(widths([50, 200])).toEqual(["25%", "100%"]);
  });
});

it("0 件になるものは出さない。1 つも残らなければ、一覧ごと出さない", () => {
  const none = { name: "Ito", count: 0, chosen: false, href: "/" };
  const { rerender } = renderInApp(<FilterMenu label="著者" options={[none, options[1]!]} />);
  expect(screen.getAllByRole("link", { hidden: true })).toHaveLength(1);

  rerender(<FilterMenu label="著者" options={[none]} />);
  expect(screen.queryByText("著者")).not.toBeInTheDocument();
});
