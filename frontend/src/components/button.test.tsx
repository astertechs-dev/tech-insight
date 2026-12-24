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

  it("ダブルクリックの間に画面が変わり、2 回目がほかのものに当たっても、なかったことにする", () => {
    const { button } = renderButton();
    const onClick = vi.fn();
    render(<input type="checkbox" onClick={onClick} />);
    const other = screen.getByRole("checkbox");

    fireEvent.click(button, { detail: 1 });
    fireEvent.click(other, { detail: 2 });
    expect(other).not.toBeChecked();
    expect(onClick).not.toHaveBeenCalled();

    fireEvent.click(other, { detail: 1 });
    expect(other).toBeChecked();
    fireEvent.click(other, { detail: 2 }); // ボタンから続くものでなければ、止めない
    expect(other).not.toBeChecked();
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it("ほかのところから続くダブルクリックの 2 回目が当たっても、押したことにしない", () => {
    const { onClick, button } = renderButton();
    fireEvent.click(button, { detail: 2 });
    expect(onClick).not.toHaveBeenCalled();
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
