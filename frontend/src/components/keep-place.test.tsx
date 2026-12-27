import { render, screen } from "@testing-library/react";
import { createRef } from "react";
import { describe, expect, it } from "vitest";
import { KeepPlace } from "./keep-place";

/** 外側と内側の枠を重ね、`names` のボタンを内側に、`outer` のボタンを外側に置く。 */
function renderFrames(names: string[] | null, outer = "外側のボタン") {
  const page = (names: string[] | null, outer: string) => (
    <>
      <input />
      <KeepPlace role="group" aria-label="外側">
        <button key={outer}>{outer}</button>
        {names && (
          <KeepPlace role="group" aria-label="内側">
            {names.map((name) => (
              <button key={name}>{name}</button>
            ))}
          </KeepPlace>
        )}
      </KeepPlace>
    </>
  );
  const { rerender } = render(page(names, outer));
  return (names: string[] | null, outer = "外側のボタン") => rerender(page(names, outer));
}

const button = (name: string) => screen.getByRole("button", { name });
const frame = (name: string) => screen.getByRole("group", { name });

describe("KeepPlace", () => {
  it("操作していたものが消えると、現在地を枠に残す", () => {
    const show = renderFrames(["a", "b"]);
    button("a").focus();

    show(["b"]);

    expect(frame("内側")).toHaveFocus();
  });

  it("枠ごと消えると、残っている外側の枠に移す", () => {
    const show = renderFrames(["a"]);
    button("a").focus();

    show(null);

    expect(frame("外側")).toHaveFocus();
  });

  it("続けて消えても、現在地を残す", () => {
    const show = renderFrames(["a", "b"]);
    button("a").focus();
    show(["b"]);

    show(null);

    expect(frame("外側")).toHaveFocus();
  });

  it("枠の代わりに移るところがあれば、そこへ移す", () => {
    const heading = createRef<HTMLHeadingElement>();
    const page = (names: string[]) => (
      <>
        <h1 ref={heading} tabIndex={-1}>
          見出し
        </h1>
        <KeepPlace to={heading}>
          {names.map((name) => (
            <button key={name}>{name}</button>
          ))}
        </KeepPlace>
      </>
    );
    const { rerender } = render(page(["a"]));
    button("a").focus();

    rerender(page([]));

    expect(screen.getByRole("heading")).toHaveFocus();
  });

  it("ほかのものが消えても、残っているものを操作している人の現在地は動かさない", () => {
    const show = renderFrames(["a", "b"]);
    button("a").focus();

    show(["a"], "入れ替わったボタン");

    expect(button("a")).toHaveFocus();
  });

  it("枠の外を操作している人の現在地は動かさない", () => {
    const show = renderFrames(["a"]);
    screen.getByRole("textbox").focus();

    show(null);

    expect(screen.getByRole("textbox")).toHaveFocus();
  });

  it("どこも操作していなければ、現在地を枠に移さない", () => {
    const show = renderFrames(["a"]);

    show(null);

    expect(document.body).toHaveFocus();
  });
});
