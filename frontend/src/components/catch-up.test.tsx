import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { reload } from "@/lib/reload";
import { renderInApp } from "@/test/render";
import { SwitchLink, useCatchUp } from "./switch-link";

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

/** 次の画面を受け取り終えたことにする */
let arrive: (href: string) => void;

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(reload).mockClear();
  arrive = () => {};
  vi.stubGlobal(
    "PerformanceObserver",
    class {
      constructor(callback: (list: { getEntries: () => object[] }) => void) {
        arrive = (href) => {
          const { href: name } = new URL(href, window.location.href);
          callback({ getEntries: () => [{ name, startTime: performance.now() }] });
        };
      }
      observe() {}
      disconnect() {
        arrive = () => {};
      }
    },
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** 「戻る」で URL だけが変わったことにする */
function goBack(href: string, link = "/elsewhere") {
  window.history.pushState(null, "", "/articles?sort=oldest");
  render(
    <>
      <Screen />
      <a href={link} onClick={(event) => event.preventDefault()}>
        ほかの画面
      </a>
    </>,
  );
  vi.runAllTimers();
  window.history.pushState({ chosen: "article-5", left: { key: "{}", top: 300 } }, "", href);
  const told = vi.spyOn(window.history, "replaceState");
  window.dispatchEvent(new PopStateEvent("popstate"));
  return told;
}

it("URL だけが戻っていたら、画面に知らせる", () => {
  const told = goBack("/articles");
  vi.runAllTimers();
  expect(told).toHaveBeenCalledExactlyOnceWith(
    { chosen: "article-5", left: { key: "{}", top: 300 } }, // 「戻る」で帰ってきたところから、続けられるように残す
    "",
    `${window.location.origin}/articles`,
  );
});

it("次の画面を受け取っても変わらなければ、読み込み直す。届くまでは待つ", () => {
  goBack("/articles");
  vi.advanceTimersByTime(10_000);
  arrive("/articles?page=2&_rsc=a");
  arrive("/articles");
  vi.advanceTimersByTime(10_000);
  expect(reload).not.toHaveBeenCalled();

  arrive("/articles?_rsc=a");
  vi.advanceTimersByTime(900);
  expect(reload).not.toHaveBeenCalled();
  vi.advanceTimersByTime(100);
  expect(reload).toHaveBeenCalledOnce();
});

it("待っている間にほかのリンクを押したら、邪魔をしない", () => {
  const told = goBack("/articles");
  arrive("/articles?_rsc=a");
  fireEvent.click(screen.getByText("ほかの画面"));
  vi.runAllTimers();
  expect(told).not.toHaveBeenCalled();
  expect(reload).not.toHaveBeenCalled();
});

it("画面が動き出した直後に押した SwitchLink が届かなければ、画面に知らせる", () => {
  window.history.pushState(null, "", "/articles?sort=oldest");
  renderInApp(
    <>
      <Screen />
      <SwitchLink href="/articles?sort=newest">新しい順</SwitchLink>
    </>,
  );
  fireEvent.click(screen.getByText("新しい順"));
  const told = vi.spyOn(window.history, "replaceState");
  vi.runAllTimers();
  expect(told).toHaveBeenCalledOnce();
});

it.each(["/articles", "/articles#reader"])(
  "今の画面を指すリンク %s を押しても、続けて待つ",
  (href) => {
    const told = goBack("/articles", href);
    arrive("/articles?_rsc=a");
    fireEvent.click(screen.getByText("ほかの画面"));
    vi.runAllTimers();
    expect(told).toHaveBeenCalledOnce();
    expect(reload).toHaveBeenCalledOnce();
  },
);

it("新しいタブで開いただけなら、続けて待つ", () => {
  const told = goBack("/articles");
  fireEvent.click(screen.getByText("ほかの画面"), { ctrlKey: true });
  vi.runAllTimers();
  expect(told).toHaveBeenCalledOnce();
});

it.each([
  ["画面が URL に追いついていれば", "/articles?sort=oldest"],
  ["ほかの画面へ移る途中なら", "/articles/new"],
])("%s、何もしない", (_, href) => {
  const told = goBack(href);
  arrive(`${href}${href.includes("?") ? "&" : "?"}_rsc=a`);
  vi.runAllTimers();
  expect(told).not.toHaveBeenCalled();
  expect(reload).not.toHaveBeenCalled();
});
