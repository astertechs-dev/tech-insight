import { render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { reload } from "@/lib/reload";
import { useCatchUp } from "./switch-link";

// 画面が見せている条件。Next.js が URL の変化を見落とすと、ここだけが古いまま残る
vi.mock("next/navigation", () => ({
  usePathname: () => "/articles",
  useSearchParams: () => new URLSearchParams("sort=oldest"),
}));

vi.mock("@/lib/reload", () => ({ reload: vi.fn() }));

function Screen() {
  useCatchUp();
  return null;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it.each([
  ["URL だけが戻っていたら、画面に知らせる", "/articles", true],
  ["画面が URL に追いついていれば、何もしない", "/articles?sort=oldest", false],
  ["ほかの画面へ移る途中なら、邪魔をしない", "/articles/new", false],
])("%s", (_, href, tells) => {
  window.history.pushState(null, "", "/articles?sort=oldest");
  render(<Screen />);
  vi.runAllTimers();
  window.history.pushState({ chosen: "article-5" }, "", href);
  vi.mocked(reload).mockClear();
  const told = vi.spyOn(window.history, "replaceState");

  window.dispatchEvent(new PopStateEvent("popstate"));
  vi.advanceTimersByTime(500);
  if (tells) {
    expect(told).toHaveBeenCalledExactlyOnceWith(
      { chosen: "article-5" },
      "",
      `${window.location.origin}${href}`,
    );
    expect(reload).not.toHaveBeenCalled();
    // 知らせても画面が変わらなければ、読み込み直す
    vi.runAllTimers();
    expect(reload).toHaveBeenCalledOnce();
  } else {
    vi.runAllTimers();
    expect(reload).not.toHaveBeenCalled();
    expect(told).not.toHaveBeenCalled();
  }
});
