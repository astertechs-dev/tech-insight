import type { Grain } from "./layout";

/** 1 粒の動き。どこから、どこへ */
type Flight = { from: Grain; to: Grain };

/**
 * 今の粒と新しい粒を、カテゴリごとに、左にあるものから順に結び付ける。
 *
 * 数が違えば、いくつかの粒を 1 つに合わせるか、1 つの粒をいくつかに分ける。
 */
export function flightsBetween(before: Grain[], after: Grain[]): Flight[] {
  const categories = new Set([...before, ...after].map(({ category }) => category));

  return [...categories].flatMap((category) => {
    const from = fromLeft(before, category);
    const to = fromLeft(after, category);
    const count = Math.max(from.length, to.length);
    /** 分け合う粒は、重なって濃く見えないように、1 つを残して透明にする */
    const share = (grains: Grain[], i: number) => {
      const at = Math.floor((i * grains.length) / count);
      const grain = grains[at];
      const shared = i > 0 && at === Math.floor(((i - 1) * grains.length) / count);
      return grain && (shared ? { ...grain, opacity: 0 } : grain);
    };
    return Array.from({ length: count }, (_, i) => {
      const [start, end] = [share(from, i), share(to, i)];
      return {
        from: start ?? { ...end!, opacity: 0 },
        to: end ?? { ...start!, opacity: 0 },
      };
    });
  });
}

function fromLeft(grains: Grain[], category: string): Grain[] {
  return grains
    .filter((grain) => grain.category === category)
    .sort((a, b) => a.x - b.x || b.y - a.y);
}

/** 動きの途中の粒。`progress` は、動き始めの 0 から、動き終わりの 1 まで */
export function inFlight({ from, to }: Flight, progress: number, width: number): Grain {
  // 左へ向かう粒から順に動き出す
  const delay = 0.3 * (to.x / width);
  const time = Math.min(1, Math.max(0, (progress - delay) / (1 - 0.3)));
  const eased = 1 - (1 - time) ** 4;
  const mix = (start: number, end: number) => start + (end - start) * eased;
  const hop = Math.sin(Math.PI * eased) * Math.min(26, Math.abs(to.x - from.x) * 0.1);

  return {
    category: from.category,
    x: mix(from.x, to.x),
    y: mix(from.y, to.y) - hop,
    radius: mix(from.radius, to.radius),
    opacity: mix(from.opacity, to.opacity),
  };
}
