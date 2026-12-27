import { useQuery } from "@tanstack/react-query";
import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderInApp } from "@/test/render";
import { chosenLink, LIST_ID, SwitchLink } from "./switch-link";

const receive = vi.fn(() => Promise.resolve("受け取ったもの"));

function Received() {
  return useQuery({ queryKey: ["received"], queryFn: receive }).data;
}

afterEach(() => window.history.replaceState(null, "", "/"));

/** 「次へ」を押し、ブラウザーがリンクをたどり始めたかどうかを答える。 */
async function press(onClick: () => void, keys?: MouseEventInit): Promise<boolean> {
  let followed = false;
  const observe = (event: Event) => {
    followed = !event.defaultPrevented;
    event.preventDefault(); // jsdom には、リンクの先を開く機能がない
  };
  document.addEventListener("click", observe, { once: true });
  renderInApp(
    <>
      <SwitchLink href="/?page=2" onClick={onClick}>
        次へ
      </SwitchLink>
      <Received />
    </>,
  );
  await screen.findByText("受け取ったもの");
  fireEvent.click(screen.getByRole("link", { name: "次へ" }), keys);
  return followed;
}

describe("SwitchLink", () => {
  it("押すと、開き直さずに URL を変え、「戻る」で戻れるようにする", async () => {
    const onClick = vi.fn();
    const before = window.history.length;

    expect(await press(onClick)).toBe(false);
    expect(window.location.search).toBe("?page=2");
    expect(window.history.length).toBe(before + 1);
    expect(receive).toHaveBeenCalledOnce();
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("今と同じ URL なら、履歴を増やさずに、見せているものを受け取り直す", async () => {
    window.history.replaceState(null, "", "/?page=2");
    const onClick = vi.fn();
    const before = window.history.length;

    expect(await press(onClick)).toBe(false);
    expect(window.history.length).toBe(before);
    expect(receive).toHaveBeenCalledTimes(2);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it.each([
    ["一覧を始めから見せる", "もう届いていれば", false, 0],
    ["まだ見えている前の一覧は動かさない", "次の一覧を待っている間なら", true, 900],
  ])("今と同じ URL を押すと、%s（%s）", (_, _when, waiting, top) => {
    window.history.replaceState(null, "", "/?page=2");
    renderInApp(
      <div id={LIST_ID}>
        <div aria-busy={waiting} />
        <SwitchLink href="/?page=2">次へ</SwitchLink>
      </div>,
    );
    const list = document.getElementById(LIST_ID)!;
    list.scrollTop = 900;
    fireEvent.click(screen.getByRole("link", { name: "次へ" }));
    expect(list.scrollTop).toBe(top);
  });

  it.each(["ctrlKey", "metaKey", "shiftKey", "altKey"])(
    "%s を押しながらなら、新しいタブで開くなど、ブラウザーの動きに任せる",
    async (key) => {
      const onClick = vi.fn();

      expect(await press(onClick, { [key]: true })).toBe(true);
      expect(window.location.search).toBe("");
      expect(onClick).not.toHaveBeenCalled();
    },
  );
});

describe("chosenLink", () => {
  async function goBack() {
    const moved = new Promise((resolve) => {
      window.addEventListener("popstate", resolve, { once: true });
    });
    window.history.back();
    await moved;
  }

  it("「戻る」で帰ってきたら、最後に選んだリンクが `resume` のときだけ、それを答える", async () => {
    renderInApp(
      <>
        <SwitchLink id="here" resume href="/?page=2">
          ここから続ける
        </SwitchLink>
        <SwitchLink id="other" href="/?page=3">
          ほか
        </SwitchLink>
      </>,
    );
    const [here, other] = screen.getAllByRole("link");
    expect(chosenLink()).toBeNull();

    fireEvent.click(here!);
    expect(chosenLink()).toBeNull();
    await goBack();
    expect(chosenLink()).toBe(here);

    fireEvent.click(other!);
    await goBack();
    expect(chosenLink()).toBeNull();
  });
});
