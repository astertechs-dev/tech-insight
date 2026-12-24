/**
 * ダブルクリックの 2 回目を、なかったことにする。次に押し始めたら、やめる。1 回目を受け取ったところで呼ぶ。
 *
 * 1 回目で画面が変わると、2 回目は、同じ場所に来た欄やリンクに当たる。
 */
export function ignoreSecondClick() {
  document.addEventListener("click", ignoreRest, true);
}

function ignoreRest(event: MouseEvent) {
  if (event.detail > 1) {
    event.preventDefault();
    event.stopPropagation();
  } else {
    document.removeEventListener("click", ignoreRest, true);
  }
}
