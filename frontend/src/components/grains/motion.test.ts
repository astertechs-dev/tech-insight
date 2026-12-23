import { describe, expect, it } from "vitest";
import type { Grain } from "./layout";
import { flightsBetween, inFlight } from "./motion";

const WIDTH = 100;

function grain(category: string, x: number, y = 90): Grain {
  return { category, x, y, radius: 4, opacity: 1 };
}

/** 動きの途中で、目に見える粒。左から順に並べる */
function visibleAt(progress: number, before: Grain[], after: Grain[]): Grain[] {
  return flightsBetween(before, after)
    .map((flight) => inFlight(flight, progress, WIDTH))
    .filter(({ opacity }) => opacity > 0)
    .map((grain) => ({
      ...grain,
      x: Number(grain.x.toFixed(6)),
      y: Number(grain.y.toFixed(6)),
    }))
    .sort((a, b) => a.x - b.x);
}

describe("粒の動き", () => {
  const two = [grain("DevOps", 10), grain("DevOps", 20)];
  const five = [40, 50, 60, 70, 80].map((x) => grain("DevOps", x, x / 2));

  it.each([
    ["粒の数が同じとき", two, [grain("DevOps", 70), grain("DevOps", 95)]],
    ["粒が増えるとき", two, five],
    ["粒が減るとき", five, two],
    ["カテゴリが入れ替わるとき", two, [grain("Backend", 5), grain("Backend", 50)]],
    ["粒がなくなるとき", five, []],
  ])("%s、前の図から始まり、次の図で終わる", (_, before, after) => {
    expect(visibleAt(0, before, after)).toEqual(before);
    expect(visibleAt(1, before, after)).toEqual(after);
  });

  it("左から順に結び付けるので、途中で追い越さない", () => {
    const before = [grain("DevOps", 20), grain("DevOps", 10)];
    const after = [grain("DevOps", 90), grain("DevOps", 60)];

    expect(flightsBetween(before, after).map(({ from, to }) => [from.x, to.x])).toEqual([
      [10, 60],
      [20, 90],
    ]);
  });

  it("途中では、前と次の間の、少し上にある", () => {
    const [flight] = flightsBetween([grain("DevOps", 10)], [grain("DevOps", 60)]);
    const { x, y } = inFlight(flight!, 0.35, WIDTH);

    expect(x).toBeGreaterThan(10);
    expect(x).toBeLessThan(60);
    expect(y).toBeLessThan(90);
  });
});
