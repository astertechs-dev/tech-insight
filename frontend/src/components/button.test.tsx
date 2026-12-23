import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Button } from "./button";

function renderButton(props: { repeatable?: boolean; "aria-disabled"?: boolean } = {}) {
  const onClick = vi.fn();
  render(
    <Button {...props} onClick={onClick}>
      押す
    </Button>,
  );
  return { onClick, button: screen.getByRole("button") };
}

describe("Button", () => {
  it("ダブルクリックしても、1 回だけ押したことにする", async () => {
    const { onClick, button } = renderButton();
    await userEvent.dblClick(button);
    expect(onClick).toHaveBeenCalledTimes(1);

    fireEvent.click(button); // キーボードで押すと、何回目かは 0 になる
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it("続けて押すことのあるボタンなら、押した回数だけ押したことにする", async () => {
    const { onClick, button } = renderButton({ repeatable: true });
    await userEvent.dblClick(button);
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it("押せない間も、キーボードで選べる。押しても、何もしない", async () => {
    const { onClick, button } = renderButton({ "aria-disabled": true });
    await userEvent.tab();
    expect(button).toHaveFocus();
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });
});
