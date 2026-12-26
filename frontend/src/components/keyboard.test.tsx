import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Keyboard } from "./keyboard";

const route = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => route.pathname }));

describe("近道のキー", () => {
  function open() {
    const onNext = vi.fn();
    const onSend = vi.fn();
    const onUndo = vi.fn();
    render(
      <>
        <input aria-label="探す" defaultValue="前の質問" aria-keyshortcuts="Control+K Meta+K" />
        <form>
          <textarea aria-label="本文" />
          <button>太字</button>
        </form>
        <button aria-keyshortcuts="Control+Z Meta+Z" onClick={onUndo}>
          元に戻す
        </button>
        <pre tabIndex={0}>
          コード <a href="#note">注</a>
        </pre>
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
      onUndo,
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
    expect(press("ArrowRight", {}, screen.getByRole("link", { name: "注" }))).toBe(false);
    expect(onNext).not.toHaveBeenCalled();
  });

  it("リンクでは、Ctrl キーと Enter キーを、新しいタブで開くのに使えるように残す", () => {
    const { onSend } = open();

    expect(press("Enter", { ctrlKey: true }, screen.getByRole("link", { name: "注" }))).toBe(false);
    expect(onSend).not.toHaveBeenCalled();
  });

  it("書く画面では、Ctrl キーと Z を、書いたものを元に戻すのに使えるように残す", () => {
    const { onUndo } = open();

    expect(press("z", { ctrlKey: true }, screen.getByRole("textbox", { name: "本文" }))).toBe(
      false,
    );
    expect(press("z", { metaKey: true }, screen.getByRole("button", { name: "太字" }))).toBe(false);
    expect(onUndo).not.toHaveBeenCalled();
    expect(press("z", { ctrlKey: true })).toBe(true);
    expect(onUndo).toHaveBeenCalledOnce();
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

describe("記事の画面へ移ったとき", () => {
  const view = () => (
    <>
      <button>一覧のボタン</button>
      <article tabIndex={-1}>記事</article>
      <Keyboard />
    </>
  );

  it("操作していたものが消えていたら、現在地を記事へ移す。画面を開いたときは、移さない", () => {
    route.pathname = "/articles/new";
    const { rerender } = render(view());
    expect(document.body).toHaveFocus();

    route.pathname = "/articles/7";
    rerender(view());
    expect(screen.getByRole("article")).toHaveFocus();
  });

  it("まだ操作しているものがあれば、現在地を動かさない", () => {
    const { rerender } = render(view());
    screen.getByRole("button").focus();

    route.pathname = "/articles/8";
    rerender(view());
    expect(screen.getByRole("button")).toHaveFocus();
  });
});
