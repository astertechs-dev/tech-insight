import "@testing-library/jest-dom/vitest";
import { cleanup, configure } from "@testing-library/react";
import { afterEach } from "vitest";

// 使うときに読み込む部品は、計算機が混み合っていると、はじめの 1 回だけ、数秒かかることがある。
// ここで待ちきれなかったことが分かるように、vitest.config.ts の testTimeout より短くする
configure({ asyncUtilTimeout: 10_000 });

// jsdom は、画面を送ることができない。どう見えるかは、e2e テストで確かめる
window.scrollTo = () => {};
Element.prototype.checkVisibility = () => true;
Element.prototype.scrollIntoView = () => {};
// 大きさも測れない
window.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
// 確かめる枠も、開くか閉じるかだけを真似る。後ろを押せなくすることや、現在地の移り方は、e2e テストで確かめる
HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
HTMLDialogElement.prototype.close = function () {
  if (!this.open) return;
  this.open = false;
  this.dispatchEvent(new Event("close"));
};

afterEach(cleanup);
