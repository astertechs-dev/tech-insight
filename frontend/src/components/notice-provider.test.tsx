import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { deferred } from "@/test/deferred";
import { renderInApp } from "@/test/render";
import { type Message, type NoticeExtras, useNotify } from "./notice-provider";

const place = vi.hoisted(() => ({ path: "" }));
vi.mock("next/navigation", () => ({ usePathname: () => place.path }));

beforeEach(() => {
  place.path = "/articles/1/edit";
});

/** `text` を伝えるボタンと、ほかのことを伝えるボタンだけの画面 */
function Screen({ text, extras }: { text: string; extras?: NoticeExtras }) {
  const notify = useNotify();
  return (
    <>
      <button onClick={() => notify(text, extras)}>伝える</button>
      <button onClick={() => notify("公開しました")}>ほかのことを伝える</button>
    </>
  );
}

function open(text = "保存しました", extras?: NoticeExtras) {
  const { rerender } = renderInApp(<Screen text={text} extras={extras} />);
  return {
    user: userEvent.setup(),
    move: (path: string, next = text) => {
      place.path = path;
      rerender(<Screen text={next} extras={extras} />);
    },
  };
}

const send = () => screen.getByRole("button", { name: "伝える" });
const area = () => screen.getByRole("region", { name: "お知らせ" });
const inArea = (name: string) => within(area()).getByRole("button", { name });
/** 始めから順に、読み上げる枠の中身 */
const told = () =>
  [...area().querySelectorAll("[aria-live]")].map(({ textContent }) => textContent).filter(Boolean);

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

  it("伝えたらすぐに、ふさぐ高さの分を空ける。閉じたら、元に戻す", async () => {
    // 大きさが変わったという通知を待つと、その前に画面を送る部品に、間に合わない
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.textContent ? 50 : 0;
    });
    const space = () => document.documentElement.style.getPropertyValue("--spacing-notice");
    const { user } = open();
    expect(space()).toBe("");

    await user.click(send());
    expect(space()).toBe("calc(50px + 2rem)");

    await user.click(inArea("お知らせを閉じる"));
    expect(space()).toBe("");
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

  it("元に戻せるなら、ボタンと近道のキーを添える。結果を待つ間は、続けて押しても受け付けない", async () => {
    place.path = "/articles/1";
    const waiting = deferred<Message>();
    const undo = vi.fn(() => waiting.promise);
    const { user } = open("削除しました", { undo });
    await user.click(send());
    expect(told()).toEqual(["削除しました元に戻すCtrl + Z"]); // ボタンがあることも、読み上げで伝わる

    const button = inArea("元に戻す");
    expect(button).toHaveAttribute("aria-keyshortcuts", "Control+Z Meta+Z");
    await user.click(button);
    expect(button).toHaveTextContent("元に戻しています…");
    expect(button).toHaveFocus();
    expect(button).not.toHaveAttribute("aria-keyshortcuts");
    await user.click(button);
    expect(undo).toHaveBeenCalledOnce();

    waiting.resolve({ text: "元に戻せませんでした。", failed: true, undo });
    await user.click(await within(area()).findByRole("button", { name: "もう一度試す" }));
    expect(undo).toHaveBeenCalledTimes(2);
  });

  it("元に戻す間に、ほかのことを伝えても、どちらも残す。結果は、始めたところで伝える", async () => {
    const waiting = deferred<Message>();
    const { user } = open("削除しました", { undo: () => waiting.promise });
    await user.click(send());
    await user.click(inArea("元に戻す"));
    await user.click(screen.getByRole("button", { name: "ほかのことを伝える" }));
    expect(told()).toEqual(["削除しました元に戻しています…", "公開しました"]);

    waiting.resolve({ text: "元に戻しました" });
    await waitFor(() => expect(told()).toEqual(["元に戻しました", "公開しました"]));
    await user.click(within(area()).getAllByRole("button", { name: "お知らせを閉じる" })[0]!);
    expect(told()).toEqual(["公開しました"]);
  });

  it("元に戻す間に閉じても、結果は伝える。閉じた後に伝えたものも残す", async () => {
    place.path = "/articles/1";
    const waiting = deferred<Message>();
    const { user } = open("削除しました", { undo: () => waiting.promise });
    await user.click(send());
    await user.click(inArea("元に戻す"));
    await user.click(inArea("お知らせを閉じる"));
    expect(told()).toEqual([]);

    await user.click(send());
    waiting.resolve({ text: "元に戻しました" });
    await waitFor(() => expect(told()).toEqual(["削除しました元に戻すCtrl + Z", "元に戻しました"]));
  });

  it("続けて同じことを伝えても、読み上げられるように、空けてあった枠で伝える", async () => {
    const { user } = open();
    await user.click(send());
    const next = [...area().querySelectorAll("[aria-live]")].at(-1);
    expect(next).toBeEmptyDOMElement();

    await user.click(send());
    expect(next).toHaveTextContent("保存しました");
    expect(told()).toEqual(["保存しました"]);
  });

  it("伝えてから移った先でも見せ、そこを離れたら消す", async () => {
    const { user, move } = open();
    await user.click(send());

    move("/articles/1");
    expect(area()).toHaveTextContent("保存しました");
    move("/articles/1/edit");
    expect(area()).toHaveTextContent(/^$/);
  });

  it("元に戻せるお知らせは、一覧や答えから続けて記事を選んでいる間も残す", async () => {
    const { user, move } = open("削除しました", { undo: vi.fn() });
    move("/articles/1");
    await user.click(send());

    for (const path of ["/articles", "/articles/2", "/", "/articles/3"]) {
      move(path);
      expect(told()).toEqual(["削除しました元に戻すCtrl + Z"]);
    }
    // 書く画面では、書いたものを元に戻すキーなので、近道にしない
    move("/articles/new");
    expect(told()).toEqual(["削除しました元に戻す"]);
    expect(inArea("元に戻す")).not.toHaveAttribute("aria-keyshortcuts");
    move("/articles");
    expect(told()).toEqual([]);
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
