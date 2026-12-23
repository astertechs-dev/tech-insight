import { onlineManager, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { articlesQuery } from "@/lib/api/queries";
import { createQueryClient } from "@/lib/query-client";
import { deferred } from "@/test/deferred";
import { Answer } from "./answer";

const fetch = vi.fn<typeof globalThis.fetch>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetch);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => onlineManager.setOnline(true));

function Total({ page = 1 }) {
  return (
    <Answer query={articlesQuery({ sort: "newest", page })}>
      {(list) => <p>{list ? `${list.total} 件` : "読み込み中"}</p>}
    </Answer>
  );
}

function renderTotal() {
  const client = createQueryClient();
  const total = (page?: number) => (
    <QueryClientProvider client={client}>
      <input />
      <Total page={page} />
    </QueryClientProvider>
  );
  const { rerender } = render(total());
  return { client, move: (page: number) => rerender(total(page)) };
}

const unreachable = new TypeError("fetch failed");
const answer = (total = 1000) => Response.json({ items: [], total, page: 1, per_page: 20 });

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
    const second = deferred<Response>();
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

  it("ボタンを押す前に自動で受け取れたときも、ボタンにいた人の現在地を保つ", async () => {
    fetch.mockRejectedValueOnce(unreachable).mockResolvedValueOnce(answer());
    const { client } = renderTotal();
    (await screen.findByRole("button", { name: "もう一度試す" })).focus();

    void client.refetchQueries();

    expect((await screen.findByText("1000 件")).parentElement).toHaveFocus();
  });

  it("自動で受け取れても、ほかの場所を操作している人の現在地は動かさない", async () => {
    fetch.mockRejectedValueOnce(unreachable).mockResolvedValueOnce(answer());
    const { client } = renderTotal();
    await screen.findByRole("alert");
    screen.getByRole("textbox").focus();

    void client.refetchQueries();

    await screen.findByText("1000 件");
    expect(screen.getByRole("textbox")).toHaveFocus();
  });

  it("ほかのことを尋ねると、届くまでは前のものを残す", async () => {
    const second = deferred<Response>();
    fetch.mockResolvedValueOnce(answer()).mockReturnValueOnce(second.promise);
    const { move } = renderTotal();
    const shown = await screen.findByText("1000 件");
    expect(shown.parentElement).toHaveAttribute("aria-busy", "false");

    move(2);
    expect(shown).toHaveTextContent("1000 件");
    expect(shown.parentElement).toHaveAttribute("aria-busy", "true");

    second.resolve(answer(999));
    await waitFor(() => expect(shown).toHaveTextContent("999 件"));
    expect(shown.parentElement).toHaveAttribute("aria-busy", "false");
  });

  it("前のものを受け取ってあっても、受け取れなかったら理由を伝え、試している間も見せ続ける", async () => {
    fetch
      .mockResolvedValueOnce(answer())
      .mockRejectedValueOnce(unreachable)
      .mockReturnValueOnce(deferred<Response>().promise);
    const { move } = renderTotal();
    await screen.findByText("1000 件");

    move(2);
    await userEvent.click(await screen.findByRole("button", { name: "もう一度試す" }));

    const reason = screen.getByRole("alert");
    expect(reason).toHaveTextContent("API から返事がありません");
    expect(reason.parentElement).toHaveAttribute("aria-busy", "false");
    expect(screen.queryByText("1000 件")).not.toBeInTheDocument();
  });

  it("一度受け取れなかったものをもう一度尋ねると、結果が出るまで、前の失敗は見せない", async () => {
    fetch
      .mockResolvedValueOnce(answer())
      .mockRejectedValueOnce(unreachable)
      .mockReturnValueOnce(deferred<Response>().promise);
    const { move } = renderTotal();
    await screen.findByText("1000 件");
    move(2);
    await screen.findByRole("alert");

    move(1);
    expect(screen.getByText("1000 件")).toBeVisible();
    move(2);

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByText("1000 件")).toBeVisible();
  });

  it("ブラウザーがオフラインだと判断していても、待ち続けずに理由を伝える", async () => {
    onlineManager.setOnline(false);
    fetch.mockRejectedValueOnce(unreachable);
    renderTotal();

    expect(await screen.findByRole("alert")).toHaveTextContent("API から返事がありません");
  });
});
