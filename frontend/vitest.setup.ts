import "@testing-library/jest-dom/vitest";
import { cleanup, configure } from "@testing-library/react";
import { afterEach } from "vitest";

// 使うときに読み込む部品は、はじめの 1 回だけ、既定の 1 秒より長くかかることがある
configure({ asyncUtilTimeout: 5_000 });

// jsdom は、画面を送ることができない。どう見えるかは、e2e テストで確かめる
window.scrollTo = () => {};
Element.prototype.checkVisibility = () => true;
Element.prototype.scrollIntoView = () => {};
// 確かめる枠も、開くか閉じるかだけを真似る。後ろを押せなくすることや、現在地の移り方は、e2e テストで確かめる
HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
HTMLDialogElement.prototype.close = function () {
  this.open = false;
  this.dispatchEvent(new Event("close"));
};

afterEach(cleanup);
