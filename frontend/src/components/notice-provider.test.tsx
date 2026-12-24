import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderInApp } from "@/test/render";
import { useNotify } from "./notice-provider";

const place = vi.hoisted(() => ({ path: "" }));
vi.mock("next/navigation", () => ({ usePathname: () => place.path }));

beforeEach(() => {
  place.path = "/articles/1/edit";
});

type ScreenProps = { text: string; retry?: { href: string; name: string } };

/** `text` を伝えるボタンだけの画面 */
function Screen({ text, retry }: ScreenProps) {
  const notify = useNotify();
  return <button onClick={() => notify(text, retry)}>伝える</button>;
}

function open(text = "保存しました", retry?: ScreenProps["retry"]) {
  const { rerender } = renderInApp(<Screen text={text} retry={retry} />);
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

  it("やり直せる画面があれば、開くリンクを添える。開いたら、お知らせは閉じる", async () => {
    const retry = { href: "#edit", name: "編集する画面を開く" };
    const { user } = open("保存できませんでした。", retry);
    await user.click(send());

    const link = within(area()).getByRole("link", { name: "編集する画面を開く" });
    expect(link).toHaveAttribute("href", "#edit");
    await user.click(link);
    expect(area()).toHaveTextContent(/^$/);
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
