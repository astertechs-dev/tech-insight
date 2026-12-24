import { describe, expect, it } from "vitest";
import { type Box, dunes, type Grain, grainAt, nearness, peakOf, positionOf } from "./layout";

const categories = [
  { name: "AI/ML", count: 255 },
  { name: "Backend", count: 252 },
  { name: "DevOps", count: 246 },
  { name: "Frontend", count: 247 },
];
const tenTimes = categories.map(({ name, count }) => ({ name, count: count * 10 }));

const BOXES: [string, Box][] = [
  ["幅 320px の画面", { width: 250, height: 144 }],
  ["広い画面", { width: 940, height: 144 }],
];

const count = (grains: Grain[], category: string) =>
  grains.filter((grain) => grain.category === category).length;

const average = (numbers: number[]) => numbers.reduce((sum, n) => sum + n, 0) / numbers.length;

/** 枠からはみ出すか、ほかの粒に重なっている粒 */
function misplaced(grains: Grain[], { width, height }: Box): Grain[] {
  return grains.filter(
    ({ x, y, radius }, i) =>
      x < radius ||
      y < radius ||
      x > width - radius ||
      y > height - radius ||
      grains.some((other, j) => i !== j && Math.hypot(x - other.x, y - other.y) < 2 * radius),
  );
}

describe("dunes", () => {
  it("カテゴリごとに、件数と同じ数の粒で、左から順に山を作る", () => {
    const { unit, layout } = dunes(categories);
    const grains = layout({ width: 940, height: 144 });

    expect(unit).toBe(1);
    expect(categories.map(({ name }) => count(grains, name))).toEqual([255, 252, 246, 247]);
    expect(grains.every(({ opacity }) => opacity === 1)).toBe(true);
    const centers = categories.map(({ name }) =>
      average(grains.filter(({ category }) => category === name).map(({ x }) => x)),
    );
    expect(centers).toEqual([...centers].sort((a, b) => a - b));
  });

  it.each(BOXES)("%sで、1,000 件でも 10,000 件でも、枠に収まり、重ならない", (_, box) => {
    expect(misplaced(dunes(categories).layout(box), box)).toEqual([]);
    expect(misplaced(dunes(tenTimes).layout(box), box)).toEqual([]);
  });

  it("記事が多ければ、いくつかを 1 粒にまとめる", () => {
    const { unit, layout } = dunes(tenTimes);
    const grains = layout({ width: 940, height: 144 });

    expect(unit).toBe(5);
    expect(tenTimes.map(({ name }) => count(grains, name))).toEqual([510, 504, 492, 494]);
  });

  it("記事がなければ、何も置かない", () => {
    expect(dunes([]).layout({ width: 940, height: 144 })).toEqual([]);
  });
});

describe("nearness", () => {
  const ranking = {
    total: 60,
    distribution: {
      start: 0.2,
      step: 0.1,
      categories: [
        { name: "Backend", counts: [10, 20, 5, 3] },
        { name: "DevOps", counts: [2, 8, 12, 0] },
      ],
    },
    facets: {
      categories: [
        { name: "Backend", count: 5 },
        { name: "DevOps", count: 0 },
      ],
      authors: [],
      years: [],
    },
  };
  const box = { width: 400, height: 144 };

  it("1 件を 1 粒にして、質問に近いほど右に置く", () => {
    const grains = nearness(ranking).layout(box);

    expect(count(grains, "Backend")).toBe(38);
    expect(count(grains, "DevOps")).toBe(22);
    // 4 つの区間は、幅 400px の図では 100px ずつになる
    const perBin = [0, 100, 200, 300].map(
      (left) => grains.filter(({ x }) => x > left && x < left + 100).length,
    );
    expect(perBin).toEqual([12, 28, 17, 3]);
  });

  it("近いと言える件数だけ、カテゴリの中で右にある粒を濃くする", () => {
    const grains = nearness(ranking).layout(box);

    const strong = grains.filter(({ opacity }) => opacity === 1);
    const weak = grains.filter(({ opacity, category }) => opacity < 1 && category === "Backend");
    expect(strong.map(({ category }) => category)).toEqual(Array(5).fill("Backend"));
    expect(Math.min(...strong.map(({ x }) => x))).toBeGreaterThanOrEqual(
      Math.max(...weak.map(({ x }) => x)),
    );
  });

  it("粒には、カテゴリの中で何番目に近い記事かを、右から順に付ける", () => {
    const grains = nearness(ranking).layout(box);

    const backend = grains.filter(({ category }) => category === "Backend");
    const nearestFirst = backend.sort((a, b) => a.rank! - b.rank!);
    expect(nearestFirst.map(({ rank }) => rank)).toEqual([...Array(38).keys()]);
    const positions = nearestFirst.map(({ x }) => x);
    expect(positions).toEqual([...positions].sort((a, b) => b - a));
  });

  it("いくつかを 1 粒にまとめても、割合は変わらず、いちばん近い記事の粒は残る", () => {
    const counts = Array<number>(100).fill(63);
    const grains = nearness({
      total: 6300,
      distribution: { start: 0.2, step: 0.005, categories: [{ name: "Backend", counts }] },
      facets: { categories: [{ name: "Backend", count: 1 }], authors: [], years: [] },
    }).layout(box);

    expect(grains).toHaveLength(6300 / 5);
    expect(grains.filter(({ opacity }) => opacity === 1)).toHaveLength(1);
  });

  it.each(BOXES)("%sで、1 つの区間に集まっていても、枠に収まり、重ならない", (_, box) => {
    const crowded = {
      total: 10_000,
      distribution: {
        start: 0.2,
        step: 0.005,
        categories: categories.map(({ name }, i) => ({
          name,
          counts: Array.from({ length: 40 }, (_, bin) => (bin === 10 + i ? 2500 : 0)),
        })),
      },
      facets: { ...ranking.facets, categories: [] },
    };
    const { unit, layout } = nearness(crowded);
    const grains = layout(box);

    expect(unit).toBe(5);
    expect(grains).toHaveLength(2000);
    expect(misplaced(grains, box)).toEqual([]);
  });
});

describe("positionOf", () => {
  it("図の左端を 0、右端を 1 として、近さの位置を答える", () => {
    const distribution = {
      start: 0.2,
      step: 0.1,
      categories: [{ name: "Backend", counts: [1, 0, 0, 1] }],
    };

    expect(positionOf(0.2, distribution)).toBe(0);
    expect(positionOf(0.4, distribution)).toBeCloseTo(0.5);
    expect(positionOf(0.6, distribution)).toBeCloseTo(1);
  });
});

const grain = (category: string, x: number, y: number): Grain => ({
  category,
  x,
  y,
  radius: 4,
  opacity: 1,
});

describe("grainAt", () => {
  const [left, right] = [grain("", 10, 10), grain("", 20, 10)];

  it("いちばん近い粒を答える", () => {
    expect(grainAt([left, right], { x: 14, y: 12 }, 12)).toBe(left);
    expect(grainAt([left, right], { x: 16, y: 12 }, 12)).toBe(right);
  });

  it("どの粒からも離れていれば、触れていないとみなす", () => {
    expect(grainAt([left, right], { x: 20, y: 22 }, 12)).toBe(right);
    expect(grainAt([left, right], { x: 20, y: 23 }, 12)).toBeUndefined();
    expect(grainAt([], { x: 0, y: 0 }, 12)).toBeUndefined();
  });
});

describe("peakOf", () => {
  it("同じカテゴリの山の、いちばん高いところの真ん中を答える", () => {
    const foot = grain("Backend", 0, 20);
    const middle = grain("Backend", 20, 10);
    const others = [grain("Backend", 10, 10), grain("Backend", 30, 10), grain("DevOps", 40, 0)];

    expect(peakOf(foot, [foot, others[0]!, middle, ...others.slice(1)])).toBe(middle);
  });
});
