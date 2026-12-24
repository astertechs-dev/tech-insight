import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// jsdom は、図を描くことも、画面を送ることもできない。どう見えるかは、e2e テストで確かめる
HTMLCanvasElement.prototype.getContext = () => null;
window.scrollTo = () => {};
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
