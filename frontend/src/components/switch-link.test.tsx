import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SwitchLink } from "./switch-link";

afterEach(() => window.history.replaceState(null, "", "/"));

/** 「次へ」を押し、ブラウザーがリンクをたどり始めたかどうかを答える。 */
function press(onClick: () => void, keys?: MouseEventInit): boolean {
  let followed = false;
  const observe = (event: Event) => {
    followed = !event.defaultPrevented;
    event.preventDefault(); // jsdom には、リンクの先を開く機能がない
  };
  document.addEventListener("click", observe, { once: true });
  render(
    <SwitchLink href="/?page=2" onClick={onClick}>
      次へ
    </SwitchLink>,
  );
  fireEvent.click(screen.getByRole("link", { name: "次へ" }), keys);
  return followed;
}

describe("SwitchLink", () => {
  it("押すと、開き直さずに URL を変え、「戻る」で戻れるようにする", () => {
    const onClick = vi.fn();
    const before = window.history.length;

    expect(press(onClick)).toBe(false);
    expect(window.location.search).toBe("?page=2");
    expect(window.history.length).toBe(before + 1);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("今と同じ URL なら、履歴を増やさない", () => {
    window.history.replaceState(null, "", "/?page=2");
    const onClick = vi.fn();
    const before = window.history.length;

    expect(press(onClick)).toBe(false);
    expect(window.history.length).toBe(before);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it.each(["ctrlKey", "metaKey", "shiftKey", "altKey"])(
    "%s を押しながらなら、新しいタブで開くなど、ブラウザーの動きに任せる",
    (key) => {
      const onClick = vi.fn();

      expect(press(onClick, { [key]: true })).toBe(true);
      expect(window.location.search).toBe("");
      expect(onClick).not.toHaveBeenCalled();
    },
  );
});
