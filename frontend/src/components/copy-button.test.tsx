import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, onTestFinished, test, vi } from "vitest";
import { CopyButton } from "./copy-button";

const button = () => screen.getByRole("button", { name: "コードをコピー" });

test("コピーできたことを、しばらくの間だけ伝える", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  onTestFinished(() => void vi.useRealTimers());
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  render(<CopyButton what="コード" text={() => "npm test"} />);

  await user.click(button());

  // コピーは押した後に終わるので、結果が出るまで待つ
  expect(await screen.findByText("コードをコピーしました")).toHaveAttribute("aria-live", "polite");
  expect(await navigator.clipboard.readText()).toBe("npm test");

  await act(() => vi.advanceTimersByTimeAsync(2_000));
  expect(screen.queryByText("コードをコピーしました")).toBeNull();
});

test("コピーできなければ、できなかったと伝える", async () => {
  const user = userEvent.setup();
  vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("許可されていない"));
  render(<CopyButton what="コード" text={() => "npm test"} />);

  await user.click(button());

  expect(await screen.findByText("コードをコピーできませんでした")).toBeVisible();
  expect(button()).toBeEnabled();
});
