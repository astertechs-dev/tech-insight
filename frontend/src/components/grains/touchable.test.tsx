import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import type { Grain } from "./layout";
import { Touchable } from "./touchable";

it("押した位置に端数があっても、隣の粒ではなく、指していた粒のリンクへ移る", () => {
  const grains = [10, 11.5].map((x): Grain => ({ category: "", x, y: 10, radius: 1, opacity: 1 }));
  const layout = () => grains;
  const pressed: string[] = [];
  render(
    <Touchable
      layout={layout}
      describe={({ x }) => <a onClick={() => void pressed.push(`左から ${x} px の粒`)}>記事</a>}
    >
      {() => <span>図</span>}
    </Touchable>,
  );

  const figure = screen.getByText("図");
  const at = { clientX: 10.9, clientY: 10.9, pointerType: "mouse" };
  fireEvent.pointerDown(figure, at);
  fireEvent.pointerUp(figure, at);
  fireEvent.click(figure, { clientX: 10, clientY: 10 }); // ブラウザーは、端数を切り捨てて伝える
  expect(pressed).toEqual(["左から 11.5 px の粒"]);

  // 押し終えたところが届かないクリックでは、前の位置を使わない
  fireEvent.click(figure, { clientX: 10, clientY: 10 });
  expect(pressed.at(-1)).toBe("左から 10 px の粒");
});
