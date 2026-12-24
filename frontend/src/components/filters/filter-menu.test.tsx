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
  const onChoose = vi.fn<() => void>();
  beforeEach(async () => {
    onChoose.mockClear();
    renderInApp(
      <div tabIndex={-1}>
        <FilterMenu label="著者" options={options} onChoose={onChoose} />
        <button>外側</button>
        <p>外側の文</p>
      </div>,
    );
    await userEvent.click(summary());
    expect(menu()).toHaveAttribute("open");
  });

  it("選ぶと閉じて、選んだことを知らせ、キーボードで操作している人は、開く前の場所に戻る", async () => {
    await userEvent.click(screen.getByRole("link", { name: /^Ito/ }));

    expect(window.location.search).toBe("?author=Ito");
    expect(onChoose).toHaveBeenCalledOnce();
    expect(menu()).not.toHaveAttribute("open");
    expect(summary()).toHaveFocus();
  });

  it("Esc キーで、選ばずに閉じる", async () => {
    screen.getByRole("link", { name: /^Ito/ }).focus();
    await userEvent.keyboard("{Escape}");

    expect(window.location.search).toBe("");
    expect(onChoose).not.toHaveBeenCalled();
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

describe("件数を表す棒", () => {
  const widths = (counts: number[]) => {
    const options = counts.map((count, i) => {
      return { name: `${i}`, count, chosen: false, href: `/?author=${i}` };
    });
    const { container } = renderInApp(
      <FilterMenu label="著者" options={options} onChoose={vi.fn()} />,
    );
    const bars = container.querySelectorAll<HTMLElement>("[style]");
    return [...bars].map((bar) => bar.style.width);
  };

  it("いちばん多いものを端まで伸ばし、ほかはそれに対する割合にする", () => {
    expect(widths([50, 200, 0])).toEqual(["25%", "100%", "0%"]);
  });

  it("0 件のものしかなければ、伸ばさない", () => {
    expect(widths([0])).toEqual(["0%"]);
  });
});
