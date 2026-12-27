import { expect, it } from "vitest";
import { pagesToShow } from "./pages";

it.each([
  [1, 1, [1]],
  [1, 2, [1, 2]],
  [1, 50, [1, 2, "skip", 50]],
  [3, 50, [1, 2, 3, 4, "skip", 50]],
  [4, 50, [1, 2, 3, 4, 5, "skip", 50]],
  [5, 50, [1, "skip", 4, 5, 6, "skip", 50]],
  [50, 50, [1, "skip", 49, 50]],
])("%i ページ目（全 %i ページ）では %j を見せる", (current, last, expected) => {
  expect(pagesToShow(current, last)).toEqual(expected);
});
