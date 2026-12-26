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

type Callback = (list: { getEntries: () => object[] }) => void;
const watching = new Set<Callback>();

/** 次の画面を受け取り終えたことにする */
function arrive(href: string) {
  const { href: name } = new URL(href, window.location.href);
  watching.forEach((callback) =>
    callback({ getEntries: () => [{ name, startTime: performance.now() }] }),
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(reload).mockClear();
  watching.clear();
  vi.stubGlobal(
    "PerformanceObserver",
    class {
      constructor(private callback: Callback) {}
      observe = () => watching.add(this.callback);
      disconnect = () => watching.delete(this.callback);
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

it("前の画面を受け取っている途中で、もう一度戻って止まっても、読み込み直す", () => {
  goBack("/articles?page=2");
  window.history.pushState(null, "", "/articles");
  window.dispatchEvent(new PopStateEvent("popstate"));

  arrive("/articles?page=2&_rsc=a"); // 次の画面は、新しく受け取らないことがある
  vi.advanceTimersByTime(1_000);
  expect(reload).toHaveBeenCalledOnce();
  expect(watching.size).toBe(1); // 受け取り終えた画面は、もう待たない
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
