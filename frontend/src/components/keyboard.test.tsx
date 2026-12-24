import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Keyboard } from "./keyboard";

describe("近道のキー", () => {
  function open() {
    const onNext = vi.fn();
    const onSend = vi.fn();
    render(
      <>
        <input aria-label="探す" defaultValue="前の質問" aria-keyshortcuts="Control+K Meta+K" />
        <textarea aria-label="本文" />
        <pre tabIndex={0}>コード</pre>
        <button aria-keyshortcuts="ArrowRight" onClick={onNext}>
          次の記事
        </button>
        <button aria-keyshortcuts="Control+Enter Meta+Enter" onClick={onSend}>
          公開する
        </button>
        <Keyboard />
      </>,
    );
    return {
      onNext,
      onSend,
      search: screen.getByRole<HTMLInputElement>("textbox", { name: "探す" }),
    };
  }

  /** キーを押して、ブラウザーのもともとの働きを止めたかを答える */
  const press = (key: string, options: KeyboardEventInit = {}, target: Element = document.body) =>
    !fireEvent.keyDown(target, { key, ...options });

  it.each([{ ctrlKey: true }, { metaKey: true }])(
    "%o と K を押すと、書く欄へ移り、前に書いたものを選ぶ",
    (modifier) => {
      const { search } = open();

      expect(press("k", modifier)).toBe(true);
      expect(search).toHaveFocus();
      expect([search.selectionStart, search.selectionEnd]).toEqual([0, 4]);
    },
  );

  it("ほかのキーと一緒に押していなければ、文字のキーでは、何もしない", () => {
    const { search } = open();

    expect(press("k")).toBe(false);
    expect(press("k", { ctrlKey: true, shiftKey: true })).toBe(false);
    expect(press("k", { ctrlKey: true, altKey: true })).toBe(false);
    expect(search).not.toHaveFocus();
  });

  it("キーを押し続けても、ボタンは 1 回だけ押したことにする", () => {
    const { onNext } = open();

    expect(press("ArrowRight")).toBe(true);
    expect(press("ArrowRight", { repeat: true })).toBe(true);
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it("書いている途中や、中を送れるところでは、矢印キーを横取りしない", () => {
    const { onNext } = open();

    expect(press("ArrowRight", {}, screen.getByRole("textbox", { name: "本文" }))).toBe(false);
    expect(press("ArrowRight", {}, screen.getByText("コード"))).toBe(false);
    expect(onNext).not.toHaveBeenCalled();
  });

  it("書いている途中でも、Ctrl キーと一緒に押せば働く。漢字に変換している間は、働かない", () => {
    const { onSend } = open();
    const body = screen.getByRole("textbox", { name: "本文" });

    expect(press("Enter", { ctrlKey: true, isComposing: true }, body)).toBe(false);
    expect(onSend).not.toHaveBeenCalled();
    expect(press("Enter", { ctrlKey: true }, body)).toBe(true);
    expect(onSend).toHaveBeenCalledTimes(1);
  });

  it("ほかの部品が使ったキーや、枠を開いて確かめている間のキーでは、何もしない", () => {
    const { onNext } = open();

    const use = (event: Event) => event.preventDefault();
    document.addEventListener("keydown", use);
    press("ArrowRight");
    document.removeEventListener("keydown", use);
    render(<dialog open>確かめる枠</dialog>);
    press("ArrowRight");
    expect(onNext).not.toHaveBeenCalled();
  });
});
