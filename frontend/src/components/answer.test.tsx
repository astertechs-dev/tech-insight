import { onlineManager, queryOptions } from "@tanstack/react-query";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/error";
import { deferred } from "@/test/deferred";
import { renderInApp } from "@/test/render";
import { Answer } from "./answer";
import { PATIENCE_MS } from "./waiting";

const ask = vi.fn<() => Promise<string>>();
const unreachable = new ApiError(new TypeError("fetch failed"));

beforeEach(() => vi.spyOn(console, "error").mockImplementation(() => {}));
afterEach(() => {
  onlineManager.setOnline(true);
  vi.useRealTimers();
});

function Page({ number }: { number: number }) {
  const query = queryOptions({ queryKey: ["page", number], queryFn: ask });
  return (
    <Answer query={query} waiting="探しています…">
      {(text = "読み込み中") => <button>{text}</button>}
    </Answer>
  );
}

function renderPage() {
  const page = (number: number) => (
    <>
      <input />
      <Page number={number} />
    </>
  );
  const { client, rerender } = renderInApp(page(1));
  return { client, move: (number: number) => rerender(page(number)) };
}

/** `Answer` が、受け取ったものや失敗の理由を入れる、外側の箱 */
const boxOf = (element: HTMLElement) => element.closest("[tabindex]");

describe("Answer", () => {
  it("受け取れなかったら理由を伝え、もう一度試すと続きから使える", async () => {
    ask.mockRejectedValueOnce(unreachable).mockResolvedValueOnce("届いた");
    renderPage();
    expect(screen.getByText("読み込み中")).toBeVisible();

    expect(await screen.findByRole("alert")).toHaveTextContent("API から返事がありません");
    await userEvent.click(screen.getByRole("button", { name: "もう一度試す" }));

    expect(await screen.findByText("届いた")).toBeVisible();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("試している間も理由を見せ続け、キーボードで操作している人の現在地を保つ", async () => {
    const second = deferred<string>();
    ask.mockRejectedValueOnce(unreachable).mockReturnValueOnce(second.promise);
    renderPage();
    const button = await screen.findByRole("button", { name: "もう一度試す" });

    await userEvent.click(button);
    expect(screen.getByRole("alert")).toHaveTextContent("API から返事がありません");
    expect(button).toHaveTextContent("試しています…");
    await userEvent.click(button);
    expect(ask).toHaveBeenCalledTimes(2);

    second.reject(unreachable);
    await waitFor(() => expect(button).toHaveTextContent("もう一度試す"));
    expect(button).toHaveFocus();

    ask.mockResolvedValueOnce("届いた");
    await userEvent.keyboard("{Enter}");
    expect(boxOf(await screen.findByText("届いた"))).toHaveFocus();
  });

  it("ボタンを押す前に自動で受け取れたときも、ボタンにいた人の現在地を保つ", async () => {
    ask.mockRejectedValueOnce(unreachable).mockResolvedValueOnce("届いた");
    const { client } = renderPage();
    (await screen.findByRole("button", { name: "もう一度試す" })).focus();

    void client.refetchQueries();

    expect(boxOf(await screen.findByText("届いた"))).toHaveFocus();
  });

  it("受け取ったものが失敗に変わっても、その中を操作していた人の現在地を保つ", async () => {
    ask.mockResolvedValueOnce("届いた").mockRejectedValueOnce(unreachable);
    const { move } = renderPage();
    (await screen.findByRole("button", { name: "届いた" })).focus();

    move(2);

    expect(boxOf(await screen.findByRole("alert"))).toHaveFocus();
  });

  it("自動で受け取れても、ほかの場所を操作している人の現在地は動かさない", async () => {
    ask.mockRejectedValueOnce(unreachable).mockResolvedValueOnce("届いた");
    const { client } = renderPage();
    await screen.findByRole("alert");
    screen.getByRole("textbox").focus();

    void client.refetchQueries();

    await screen.findByText("届いた");
    expect(screen.getByRole("textbox")).toHaveFocus();
  });

  it("ほかのことを尋ねると、届くまでは前のものを残す", async () => {
    const second = deferred<string>();
    ask.mockResolvedValueOnce("前のもの").mockReturnValueOnce(second.promise);
    const { move } = renderPage();
    const shown = await screen.findByText("前のもの");
    expect(boxOf(shown)).toHaveAttribute("aria-busy", "false");

    move(2);
    expect(shown).toHaveTextContent("前のもの");
    expect(boxOf(shown)).toHaveAttribute("aria-busy", "true");

    second.resolve("次のもの");
    await waitFor(() => expect(shown).toHaveTextContent("次のもの"));
    expect(boxOf(shown)).toHaveAttribute("aria-busy", "false");
  });

  it("次のものを長く待つときは、待っていることを、届くまで伝える", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const second = deferred<string>();
    ask
      .mockResolvedValueOnce("前のもの")
      .mockReturnValueOnce(second.promise)
      .mockReturnValueOnce(deferred<string>().promise);
    const { move } = renderPage();
    const shown = await screen.findByText("前のもの");

    move(2);
    await act(() => vi.advanceTimersByTimeAsync(PATIENCE_MS - 100));
    expect(screen.queryByText("探しています…")).not.toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(100));
    const waiting = screen.getByText("探しています…");
    // 読み上げは、忙しいと印の付いたところの中で起きたことを、伝えないことがある
    expect(boxOf(shown)).not.toContainElement(waiting);
    expect(waiting.closest("[aria-live=polite]")).toBeInTheDocument();

    second.resolve("次のもの");
    await waitFor(() => expect(shown).toHaveTextContent("次のもの"));
    expect(waiting).not.toBeInTheDocument();
    move(3); // 次に待つときは、また少し様子を見てから伝える
    expect(screen.queryByText("探しています…")).not.toBeInTheDocument();
  });

  it("短く待つことが続いても、待っていることは伝えない", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const [second, third] = [deferred<string>(), deferred<string>()];
    ask
      .mockResolvedValueOnce("前のもの")
      .mockReturnValueOnce(second.promise)
      .mockReturnValueOnce(third.promise);
    const { move } = renderPage();
    const shown = await screen.findByText("前のもの");

    move(2);
    await act(() => vi.advanceTimersByTimeAsync(PATIENCE_MS - 100));
    second.resolve("次のもの");
    await waitFor(() => expect(shown).toHaveTextContent("次のもの"));
    move(3);
    await act(() => vi.advanceTimersByTimeAsync(PATIENCE_MS - 100));

    expect(screen.queryByText("探しています…")).not.toBeInTheDocument();
  });

  it("前のものを受け取ってあっても、受け取れなかったら理由を伝え、試している間も見せ続ける", async () => {
    ask
      .mockResolvedValueOnce("前のもの")
      .mockRejectedValueOnce(unreachable)
      .mockReturnValueOnce(deferred<string>().promise);
    const { move } = renderPage();
    await screen.findByText("前のもの");

    move(2);
    await userEvent.click(await screen.findByRole("button", { name: "もう一度試す" }));

    const reason = screen.getByRole("alert");
    expect(reason).toHaveTextContent("API から返事がありません");
    expect(boxOf(reason)).toHaveAttribute("aria-busy", "false");
    expect(screen.queryByText("前のもの")).not.toBeInTheDocument();
  });

  it("受け取れなかったあとで、ほかのことを尋ねたら、それより前のものにも、失敗にも戻さない", async () => {
    ask
      .mockResolvedValueOnce("前のもの")
      .mockRejectedValueOnce(unreachable)
      .mockReturnValueOnce(deferred<string>().promise)
      .mockReturnValueOnce(deferred<string>().promise);
    const { move } = renderPage();
    await screen.findByText("前のもの");
    move(2);
    await screen.findByRole("alert");

    for (const number of [3, 2]) {
      move(number);
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(screen.getByText("読み込み中")).toBeVisible();
    }
  });

  it("一度受け取れなかったものをもう一度尋ねると、結果が出るまで、前の失敗は見せない", async () => {
    ask
      .mockResolvedValueOnce("前のもの")
      .mockRejectedValueOnce(unreachable)
      .mockReturnValueOnce(deferred<string>().promise);
    const { move } = renderPage();
    await screen.findByText("前のもの");
    move(2);
    await screen.findByRole("alert");

    move(1);
    expect(screen.getByText("前のもの")).toBeVisible();
    move(2);

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByText("前のもの")).toBeVisible();
  });

  it("ブラウザーがオフラインだと判断していても、待ち続けずに理由を伝える", async () => {
    onlineManager.setOnline(false);
    ask.mockRejectedValueOnce(unreachable);
    renderPage();

    expect(await screen.findByRole("alert")).toHaveTextContent("API から返事がありません");
  });
});
