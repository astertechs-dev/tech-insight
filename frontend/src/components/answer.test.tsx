import { onlineManager, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { articlesQuery } from "@/lib/api/queries";
import { createQueryClient } from "@/lib/query-client";
import { Answer } from "./answer";

const fetch = vi.fn<typeof globalThis.fetch>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetch);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => onlineManager.setOnline(true));

function Total() {
  const query = useQuery(articlesQuery());
  return (
    <Answer query={query}>{(data) => <p>{data ? `${data.total} 件` : "読み込み中"}</p>}</Answer>
  );
}

function renderTotal() {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <Total />
    </QueryClientProvider>,
  );
}

const unreachable = new TypeError("fetch failed");
const answer = () => Response.json({ items: [], total: 1000, page: 1, per_page: 20 });

describe("Answer", () => {
  it("受け取れなかったら理由を伝え、もう一度試すと続きから使える", async () => {
    fetch.mockRejectedValueOnce(unreachable).mockResolvedValueOnce(answer());
    renderTotal();
    expect(screen.getByText("読み込み中")).toBeVisible();

    expect(await screen.findByRole("alert")).toHaveTextContent("API から返事がありません");
    await userEvent.click(screen.getByRole("button", { name: "もう一度試す" }));

    expect(await screen.findByText("1000 件")).toBeVisible();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("試している間も理由を見せ続け、キーボードで操作している人の現在地を保つ", async () => {
    const second = Promise.withResolvers<Response>();
    fetch.mockRejectedValueOnce(unreachable).mockReturnValueOnce(second.promise);
    renderTotal();
    const button = await screen.findByRole("button", { name: "もう一度試す" });

    await userEvent.click(button);
    expect(screen.getByRole("alert")).toHaveTextContent("API から返事がありません");
    expect(button).toHaveTextContent("試しています…");
    await userEvent.click(button);
    expect(fetch).toHaveBeenCalledTimes(2);

    second.reject(unreachable);
    await waitFor(() => expect(button).toHaveTextContent("もう一度試す"));
    expect(button).toHaveFocus();

    fetch.mockResolvedValueOnce(answer());
    await userEvent.keyboard("{Enter}");
    expect((await screen.findByText("1000 件")).parentElement).toHaveFocus();
  });

  it("ブラウザーがオフラインだと判断していても、待ち続けずに理由を伝える", async () => {
    onlineManager.setOnline(false);
    fetch.mockRejectedValueOnce(unreachable);
    renderTotal();

    expect(await screen.findByRole("alert")).toHaveTextContent("API から返事がありません");
  });
});
