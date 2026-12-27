import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef, useState } from "react";
import { expect, it, vi } from "vitest";
import { Toolbar } from "./toolbar";

function Editor() {
  const [text, setText] = useState("新しい版");
  const [source] = useState(createRef<HTMLTextAreaElement>);
  return (
    <>
      <Toolbar source={source} />
      <textarea ref={source} value={text} onChange={(event) => setText(event.target.value)} />
      <output>{text}</output>
    </>
  );
}

it("文章を書き換える命令のないブラウザーでも、印を付けたり外したりできる", async () => {
  Object.assign(document, { execCommand: vi.fn(() => false) });
  const user = userEvent.setup();
  render(<Editor />);
  const field = screen.getByRole<HTMLTextAreaElement>("textbox");
  field.setSelectionRange(0, 3);

  await user.click(screen.getByRole("button", { name: "太字" }));
  expect(screen.getByRole("status")).toHaveTextContent("**新しい**版");
  expect(field).toHaveFocus();
  expect([field.selectionStart, field.selectionEnd]).toEqual([2, 5]);

  await user.click(screen.getByRole("button", { name: "太字" }));
  expect(screen.getByRole("status")).toHaveTextContent("新しい版");
});
