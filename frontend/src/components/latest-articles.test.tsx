import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, screen, within } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { act } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Listing } from "@/lib/api/queries";
import { parseConditions } from "@/lib/conditions";
import { HOME_VIEW_COOKIE, type HomeView, parseHomeView } from "@/lib/home-view";
import { createQueryClient } from "@/lib/query-client";
import { renderInApp } from "@/test/render";
import { LatestArticles } from "./latest-articles";
import { chooseHomeView } from "./use-home-view";

const listing = (count: number) =>
  ({
    kind: "listing",
    conditions: parseConditions({}),
    items: Array.from({ length: count }, (_, i) => ({
      id: i + 1,
      title: `記事 ${i + 1}: 副題`,
      excerpt: `書き出し ${i + 1}`,
      author: "Sato",
      category: "Backend",
      published_at: "2025-09-20T00:00:00Z",
    })),
    facets: { categories: [], authors: [], years: [] },
  }) as unknown as Listing;

const latest = (initialView: HomeView = "cards", count = 20) => (
  <LatestArticles
    listing={listing(count)}
    mode="semantic"
    initialView={initialView}
    onLeave={vi.fn()}
    onOpen={vi.fn()}
  />
);
const view = (name: string) =>
  within(screen.getByRole("group", { name: "並べ方" })).getByRole("button", { name });

beforeEach(() => {
  chooseHomeView("cards");
  document.cookie = `${HOME_VIEW_COOKIE}=; path=/; max-age=0`;
});

describe("LatestArticles", () => {
  it("はじめはカードにして、9 件を並べる", () => {
    renderInApp(latest());
    expect(view("カード")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getAllByRole("listitem")).toHaveLength(9);
  });

  it("一覧を選ぶと、届いた記事をすべて、絵と書き出しを付けて並べる", () => {
    renderInApp(latest());
    fireEvent.click(view("一覧"));

    expect(view("一覧")).toHaveAttribute("aria-pressed", "true");
    expect(view("カード")).toHaveAttribute("aria-pressed", "false");
    expect(screen.getAllByRole("listitem")).toHaveLength(20);
    expect(screen.getByText("書き出し 20")).toBeVisible();
    expect(document.querySelectorAll("[data-ornament]")).toHaveLength(20);

    fireEvent.click(view("カード"));
    expect(screen.getAllByRole("listitem")).toHaveLength(9);
  });

  it("開き直しても、選んだ並べ方が残る", () => {
    const { unmount } = renderInApp(latest());
    fireEvent.click(view("一覧"));
    expect(document.cookie).toContain("home-view=list");
    unmount();

    renderInApp(latest());
    expect(view("一覧")).toHaveAttribute("aria-pressed", "true");
  });

  it("Cookie を使えない設定でも、開いている間は切り替えられる", () => {
    vi.spyOn(document, "cookie", "set").mockImplementation(() => {});
    renderInApp(latest());
    fireEvent.click(view("一覧"));
    expect(screen.getAllByRole("listitem")).toHaveLength(20);
    fireEvent.click(view("カード"));
    expect(screen.getAllByRole("listitem")).toHaveLength(9);
  });

  it("サーバーで読んだ並べ方を、動き出しても変えない", async () => {
    document.cookie = `${HOME_VIEW_COOKIE}=list; path=/`;
    const app = (
      <QueryClientProvider client={createQueryClient()}>{latest("list")}</QueryClientProvider>
    );
    const place = document.body.appendChild(document.createElement("div"));
    place.innerHTML = renderToString(app);
    expect(within(place).getAllByRole("listitem")).toHaveLength(20);

    const onRecoverableError = vi.fn();
    const root = await act(async () => hydrateRoot(place, app, { onRecoverableError }));
    expect(within(place).getAllByRole("listitem")).toHaveLength(20);
    expect(onRecoverableError).not.toHaveBeenCalled();
    act(() => root.unmount());
    place.remove();
  });

  it("記事がなければ、並べ方を選ばせない", () => {
    renderInApp(latest("cards", 0));
    expect(screen.getByText("記事はまだありません。")).toBeVisible();
    expect(screen.queryByRole("group", { name: "並べ方" })).not.toBeInTheDocument();
  });
});

it.each([
  ["list", "list"],
  ["cards", "cards"],
  [undefined, "cards"],
  ["blue", "cards"],
])("Cookie の値 %j を、%s と読む", (value, expected) => {
  expect(parseHomeView(value)).toBe(expected);
});
