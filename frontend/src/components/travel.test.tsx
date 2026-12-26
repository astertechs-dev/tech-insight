import { fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { reload } from "@/lib/reload";
import { renderInApp } from "@/test/render";
import { SwitchLink } from "./switch-link";
import { Travel, useInPlace } from "./travel";

const shown = vi.hoisted(() => ({ path: "", search: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => shown.path,
  useSearchParams: () => new URLSearchParams(shown.search),
}));

vi.mock("@/lib/reload");

/** 今の文書の印。時計を止めると変わるので、先に読んでおく */
const opened = performance.timeOrigin;
const LEFT = { chosen: "article-5", left: { key: "{}", top: 300 } };

/** Next.js の代わり。URL が変わったと知らされるたびに、その URL と、画面を描くのに使う組み立てを残す */
const told: { url: string; built: unknown }[] = [];
/** Next.js が、「戻る」の行き先の画面を受け取りに行ったか */
const received = vi.fn();

function startWatching() {
  const write = History.prototype.replaceState.bind(window.history);
  vi.spyOn(window.history, "replaceState").mockImplementation((state, title, url) => {
    const built = window.history.state?.built;
    if (url) told.push({ url: `${window.location.pathname}${window.location.search}`, built });
    write({ ...state, built }, title, url);
  });
  window.addEventListener("popstate", received);
}

/** 記事を探して読む画面 */
function Exploring() {
  useInPlace();
  return <SwitchLink href="/articles?sort=newest">新しい順</SwitchLink>;
}

/** 画面を開き、Next.js が URL の変化を見始めるまで待つ */
function open(path: string, search = "") {
  render(path, search);
  startWatching();
  vi.runAllTimers();
  expect(told).toEqual([]);
}

function render(path: string, search: string) {
  Object.assign(shown, { path, search });
  window.history.pushState({ built: "今の画面" }, "", search ? `${path}?${search}` : path);
  renderScreen();
}

const renderScreen = () =>
  renderInApp(
    <>
      {shown.path !== "/articles/new" && <Exploring />}
      <Travel />
    </>,
  );

/** 「戻る」が押されて、ブラウザーが移ったことにする。`shownBy` は、その画面を見せた文書の印 */
function goBack(href: string, shownBy = 0) {
  window.history.pushState({ built: "前に見た画面", opened: shownBy, ...LEFT }, "", href);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

beforeEach(() => {
  vi.useFakeTimers();
  told.length = 0;
  received.mockClear();
  vi.mocked(reload).mockClear();
});
afterEach(() => {
  vi.useRealTimers();
  window.removeEventListener("popstate", received);
});

describe("記事を探して読む画面", () => {
  it("一覧へ戻ると、受け取り直させずに、今の画面のまま URL が変わったことを知らせる", () => {
    open("/articles", "sort=oldest");
    goBack("/articles");
    expect(received).not.toHaveBeenCalled();
    expect(told).toEqual([{ url: "/articles", built: "今の画面" }]);
    expect(window.history.state).toMatchObject(LEFT); // 離れたときのところから、続けられるように残す
  });

  it("書く画面へ戻るときは、Next.js に任せる。その途中でリンクを押すと、今の画面のまま移る", () => {
    open("/articles", "sort=oldest");
    goBack("/articles/new");
    expect(received).toHaveBeenCalledOnce();
    expect(told).toEqual([]);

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
});

it("書く画面から、今の文書で見せた一覧へ戻るときは、Next.js に任せる", () => {
  open("/articles/new");
  goBack("/articles", opened);
  expect(received).toHaveBeenCalledOnce();
  expect(reload).not.toHaveBeenCalled();
});

describe("開き直すとき", () => {
  afterEach(() => {
    // Next.js が受け取り直すと、届いてから、元の URL に移してしまう
    expect(received).not.toHaveBeenCalled();
    expect(told).toEqual([]);
    expect(window.history.state).toEqual(LEFT);
  });

  it("書く画面から、再読み込みの前に見せた一覧へ戻る。その途中でまた戻っても、開き直す", () => {
    open("/articles/new");
    goBack("/articles?sort=oldest");
    expect(reload).toHaveBeenCalledTimes(1);
    goBack("/articles/new");
    expect(reload).toHaveBeenCalledTimes(2);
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
    renderScreen();
    startWatching();
    vi.runAllTimers();
    expect(reload).toHaveBeenCalledTimes(1);
    goBack("/articles");
    expect(reload).toHaveBeenCalledTimes(2);
  });
});
