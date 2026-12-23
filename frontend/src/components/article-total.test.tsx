import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { createQueryClient } from "@/lib/query-client";
import { ArticleTotal } from "./article-total";

const fetch = vi.fn<typeof globalThis.fetch>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetch);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

it("失敗したら理由を伝え、もう一度試すと続きから使える", async () => {
  fetch.mockRejectedValueOnce(new TypeError("fetch failed"));
  fetch.mockResolvedValueOnce(Response.json({ items: [], total: 1000, page: 1, per_page: 20 }));
  render(
    <QueryClientProvider client={createQueryClient()}>
      <ArticleTotal />
    </QueryClientProvider>,
  );

  expect(await screen.findByRole("alert")).toHaveTextContent("API から返事がありません");
  await userEvent.click(screen.getByRole("button", { name: "もう一度試す" }));

  expect(await screen.findByText("1,000 件の記事があります。")).toBeVisible();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
