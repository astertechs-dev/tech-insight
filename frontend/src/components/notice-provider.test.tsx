import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderInApp } from "@/test/render";
import { type NoticeExtras, useNotify } from "./notice-provider";

const place = vi.hoisted(() => ({ path: "" }));
vi.mock("next/navigation", () => ({ usePathname: () => place.path }));

beforeEach(() => {
  place.path = "/articles/1/edit";
});

/** `text` を伝えるボタンだけの画面 */
function Screen({ text, extras }: { text: string; extras?: NoticeExtras }) {
  const notify = useNotify();
  return <button onClick={() => notify(text, extras)}>伝える</button>;
}

function open(text = "保存しました", extras?: NoticeExtras) {
  const { rerender } = renderInApp(<Screen text={text} extras={extras} />);
  return {
    user: userEvent.setup(),
    move: (path: string, text = "保存しました") => {
      place.path = path;
      rerender(<Screen text={text} />);
    },
  };
}

const send = () => screen.getByRole("button", { name: "伝える" });
const area = () => screen.getByRole("region", { name: "お知らせ" });

describe("NoticeProvider", () => {
  it("閉じるまで見せる。文字だけを読み上げ、現在地は動かさない", async () => {
    const { user } = open();
    const live = area().querySelector("[aria-live]")!; // 伝える前から、置いておく
    expect(live).toBeEmptyDOMElement();

    await user.click(send());
    expect(live).toHaveTextContent(/^保存しました$/);
    expect(send()).toHaveFocus();

    await user.click(within(area()).getByRole("button", { name: "お知らせを閉じる" }));
    expect(area()).toHaveTextContent(/^$/);
    expect(area()).toHaveFocus();
  });

  it("続きをする画面があれば、開くリンクを添える。開いたら、お知らせは閉じる", async () => {
    const link = { href: "#edit", name: "編集する画面を開く" };
    const { user } = open("保存できませんでした。", { failed: true, link });
    await user.click(send());

    const shown = within(area()).getByRole("link", { name: "編集する画面を開く" });
    expect(shown).toHaveAttribute("href", "#edit");
    await user.click(shown);
    expect(area()).toHaveTextContent(/^$/);
  });

  it("その場でできることがあれば、ボタンを添える。次に伝えるまでは、続けて押しても受け付けない", async () => {
    const run = vi.fn();
    const action = { name: "元に戻す", doing: "元に戻しています…", run };
    const { user } = open("削除しました", { action });
    await user.click(send());
    // ボタンがあることも、読み上げで伝わる
    expect(area().querySelector("[aria-live]")).toHaveTextContent(/^削除しました元に戻す$/);

    const button = within(area()).getByRole("button", { name: "元に戻す" });
    await user.click(button);
    expect(button).toHaveTextContent("元に戻しています…");
    expect(button).toHaveFocus();
    await user.click(button);
    expect(run).toHaveBeenCalledOnce();

    await user.click(send());
    await user.click(within(area()).getByRole("button", { name: "元に戻す" }));
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("伝えてから移った先でも見せ、そこを離れたら消す", async () => {
    const { user, move } = open();
    await user.click(send());

    move("/articles/1");
    expect(area()).toHaveTextContent("保存しました");
    move("/articles/1/edit");
    expect(area()).toHaveTextContent(/^$/);
  });

  it("新しく伝えたら、入れ替えて、また移った先まで見せる", async () => {
    const { user, move } = open("保存しました");
    await user.click(send());
    move("/articles/1", "削除しました");
    await user.click(send());
    expect(area()).toHaveTextContent(/^削除しました$/);

    move("/");
    expect(area()).toHaveTextContent("削除しました");
    move("/articles/2");
    expect(area()).toHaveTextContent(/^$/);
  });
});
