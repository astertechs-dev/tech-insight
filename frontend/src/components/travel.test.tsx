import { fireEvent, screen } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { reload } from "@/lib/reload";
import { renderInApp } from "@/test/render";
import { SwitchLink } from "./switch-link";
import { Travel, useInPlace } from "./travel";

const shown = vi.hoisted(() => ({ path: "", search: "" }));
/** Next.js に、画面を受け取り直させたか */
const replace = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
  usePathname: () => shown.path,
  useSearchParams: () => new URLSearchParams(shown.search),
  useRouter: () => ({ replace }),
}));

vi.mock("@/lib/reload");

/** 今の文書の印。時計を止めると変わるので、先に読んでおく */
const opened = performance.timeOrigin;
const LEFT = { chosen: "article-5", left: { key: "{}", top: 300 } };

/** Next.js の代わり。URL が変わったと知らされるたびに、その URL と、画面を描くのに使う組み立てを残す */
const told: { url: string; built: unknown }[] = [];
/** 「戻る」が、Next.js まで届いたか */
const passed = vi.fn();

function startWatching() {
  const write = History.prototype.replaceState.bind(window.history);
  vi.spyOn(window.history, "replaceState").mockImplementation((state, title, url) => {
    const built = window.history.state?.built;
    if (url) told.push({ url: `${window.location.pathname}${window.location.search}`, built });
    write({ ...state, built }, title, url);
  });
  window.addEventListener("popstate", passed);
}

/** 記事を探して読む画面 */
function Exploring() {
  useInPlace();
  return <SwitchLink href="/articles?sort=newest">新しい順</SwitchLink>;
}

/** 画面を開き、Next.js が URL の変化を見始めるまで待つ */
function open(path: string, search = "") {
  const screen = render(path, search);
  startWatching();
  vi.runAllTimers();
  expect(told).toEqual([]);
  return screen;
}

function render(path: string, search: string) {
  Object.assign(shown, { path, search });
  window.history.pushState({ built: "今の画面" }, "", search ? `${path}?${search}` : path);
  return renderScreen();
}

const screenShown = (onReady = () => {}) => (
  <>
    {shown.path !== "/articles/new" && <Exploring />}
    <Ready then={onReady} />
    <Travel />
  </>
);
const renderScreen = (onReady?: () => void) => renderInApp(screenShown(onReady));

/** 画面が見えてから、Next.js が「戻る」を受け始めるまでの間にすること */
function Ready({ then }: { then: () => void }) {
  useEffect(then, [then]);
  return null;
}

/** 「戻る」が押されて、ブラウザーが移ったことにする。`shownBy` は、その画面を見せた文書の印 */
function goBack(href: string, shownBy = 0) {
  window.history.pushState({ built: "前に見た画面", opened: shownBy, ...LEFT }, "", href);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

beforeEach(() => {
  vi.useFakeTimers();
  told.length = 0;
  passed.mockClear();
  replace.mockClear();
  vi.mocked(reload).mockClear();
});
afterEach(() => {
  vi.useRealTimers();
  window.removeEventListener("popstate", passed);
});

describe("記事を探して読む画面", () => {
  it("一覧へ戻ると、受け取り直させずに、今の画面のまま URL が変わったことを知らせる", () => {
    open("/articles", "sort=oldest");
    goBack("/articles");
    expect(passed).not.toHaveBeenCalled();
    expect(told).toEqual([{ url: "/articles", built: "今の画面" }]);
    expect(window.history.state).toMatchObject(LEFT); // 離れたときのところから、続けられるように残す
  });

  it("書く画面へ戻るときは、Next.js に任せる。その途中でリンクを押すと、今の画面のまま移る", () => {
    const { rerender } = open("/articles", "sort=oldest");
    goBack("/articles/new");
    expect(passed).toHaveBeenCalledOnce();
    expect(told).toEqual([]);

    rerender(screenShown()); // 待つ間に描き直しても、書く画面の組み立てとは取り違えない
    fireEvent.click(screen.getByText("新しい順"));
    expect(told).toEqual([{ url: "/articles?sort=newest", built: "今の画面" }]);
  });

  it("Next.js が URL の変化を見始める前に移っていたら、見始めるのを待って知らせる", () => {
    render("/articles", "sort=oldest");
    fireEvent.click(screen.getByText("新しい順"));
    startWatching();
    vi.runAllTimers();
    expect(told).toEqual([{ url: "/articles?sort=newest", built: "今の画面" }]);
  });

  it("画面が動き出した直後に書く画面へ戻ったら、今の画面の URL が変わったとは知らせない", () => {
    render("/articles", "");
    startWatching();
    goBack("/articles/new");
    vi.runAllTimers();
    expect(passed).toHaveBeenCalledOnce();
    expect(told).toEqual([]);
  });

  it("リンクで移った先にも、この文書で見せたことを残す", () => {
    open("/articles");
    fireEvent.click(screen.getByText("新しい順"));
    expect(window.history.state).toMatchObject({ opened });
  });

  it("Next.js が履歴を書き直しても、この文書で見せたことを残す", () => {
    const { rerender } = open("/articles");
    // 見出しのリンクで、今と同じ画面をもう一度開くと、履歴に足したものが消える
    History.prototype.replaceState.call(window.history, { built: "今の画面" }, "");
    rerender(screenShown());
    expect(window.history.state).toEqual({ built: "今の画面", opened });
  });
});

describe("書く画面", () => {
  it("今の文書で見せた一覧へ戻るときは、Next.js に任せる", () => {
    open("/articles/new");
    goBack("/articles", opened);
    expect(passed).toHaveBeenCalledOnce();
    expect(replace).not.toHaveBeenCalled();
  });

  it("再読み込みの前に見せた一覧へ戻ると、受け取り直す。その途中でまた戻っても、受け取り直す", () => {
    open("/articles/new");
    for (const href of ["/articles?sort=oldest", "/articles"]) {
      goBack(href);
      expect(replace).toHaveBeenLastCalledWith(window.location.origin + href, { scroll: false });
    }
    expect(replace).toHaveBeenCalledTimes(2);
    expect(passed).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled(); // 返事を待っている公開の結果や、押したリンクを失う
  });
});

it("Next.js が「戻る」を受け始める前なら、どの画面へ戻っても、受け取り直す", () => {
  Object.assign(shown, { path: "/articles", search: "" });
  window.history.pushState({ built: "今の画面" }, "", "/articles");
  renderScreen(() => goBack("/articles/new"));
  expect(replace).toHaveBeenCalledExactlyOnceWith(window.location.href, { scroll: false });
});

describe("画面が動き出す前に戻っていたら、開き直す", () => {
  afterEach(() => {
    // Next.js が受け取り直すと、届いてから、元の URL に移してしまう
    expect(passed).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
    expect(told).toEqual([]);
    expect(window.history.state).toEqual(LEFT);
  });

  it.each([
    ["画面を作り始める前に戻っていた", "sort=oldest"],
    ["画面を作っている間に戻った", ""],
  ])("%s", (_, shownSearch) => {
    vi.spyOn(performance, "getEntriesByType").mockReturnValue([
      { name: "http://localhost/articles" } as PerformanceEntry,
    ]);
    Object.assign(shown, { path: "/articles", search: shownSearch });
    window.history.pushState({ built: "前に見た画面", ...LEFT }, "", "/articles?sort=oldest");
    const { rerender } = renderScreen();
    startWatching();
    vi.runAllTimers();
    expect(reload).toHaveBeenCalledTimes(1);

    rerender(screenShown()); // 読み込み直すまでの間に描き直しても、前から見せていた画面とは取り違えない
    expect(window.history.state).toEqual(LEFT);
    goBack("/articles");
    expect(reload).toHaveBeenCalledTimes(2);
  });
});
