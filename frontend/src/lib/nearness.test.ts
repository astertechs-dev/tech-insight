import { describe, expect, it } from "vitest";
import { semanticResults } from "@/test/search-results";
import { inShownOrder, positionOf, splitByNearness, topicsOf } from "./nearness";

const titles = ["甲: 停止", "乙: 監視", "丙: 停止", "丁", "戊: 停止"];
const near = { count: 4, threshold: 0.4 };
const names = (hits: { article: { title: string } }[]) => hits.map(({ article }) => article.title);

describe("positionOf", () => {
  it("分布の図の、左端を 0、右端を 1 とした位置を答える", () => {
    const { distribution } = semanticResults({}); // 0.2 から 0.6 まで
    expect(positionOf(0.2, distribution)).toBe(0);
    expect(positionOf(0.4, distribution)).toBeCloseTo(0.5);
    expect(positionOf(0.6, distribution)).toBeCloseTo(1);
  });
});

describe("topicsOf", () => {
  it("近い記事だけを、主題ごとに、近い順にまとめる", () => {
    const topics = topicsOf(semanticResults({ titles, near }))!;
    expect(topics.map(({ name, hits }) => [name, names(hits)])).toEqual([
      ["停止", ["甲: 停止", "丙: 停止"]],
      ["監視", ["乙: 監視"]],
      [undefined, ["丁"]],
    ]);
  });

  it("同じ主題の記事がなければ、まとめない", () => {
    expect(topicsOf(semanticResults({ titles: ["甲: 停止", "乙: 監視", "丙", "丁"] }))).toBe(
      undefined,
    );
  });
});

describe("splitByNearness", () => {
  it("次のページでは、残っている近い記事の数で分ける", () => {
    const { close, others } = splitByNearness(
      semanticResults({ titles, page: 2, near: { count: 22, threshold: 0.4 } }),
    );
    expect([close.length, others.length]).toEqual([2, 3]);
  });
});

describe("inShownOrder", () => {
  it("まとめた順に並べ、離れた記事は最後に置く", () => {
    expect(names(inShownOrder(semanticResults({ titles, near })))).toEqual([
      ...["甲: 停止", "丙: 停止", "乙: 監視", "丁", "戊: 停止"],
    ]);
  });

  it("まとめなければ、近い順のままにする", () => {
    const results = semanticResults({ titles: ["甲", "乙"] });
    expect(names(inShownOrder(results))).toEqual(["甲", "乙"]);
  });
});
