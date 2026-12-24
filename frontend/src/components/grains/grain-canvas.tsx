"use client";

import { useEffect, useRef } from "react";
import { categoryColor } from "../category";
import { type Box, FAINT, type Grain } from "./layout";
import { flightsBetween, inFlight } from "./motion";

const DURATION_MS = 950;

type GrainCanvasProps = {
  /** 図の大きさに合わせて、粒の位置を決める。別の関数に変えると、粒が新しい位置へ動く */
  layout: (box: Box) => Grain[];
  categories: string[];
  /** 図が伝えていること */
  label: string;
  /** 目立たせるカテゴリ。ほかの粒を薄くする */
  emphasized?: string;
};

/** 粒の図。粒が多いので、1 つずつ要素にせずに、canvas に描く。 */
export function GrainCanvas({ layout, categories, label, emphasized }: GrainCanvasProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  /** 今見えている粒。次に動くときは、ここから動き出す */
  const visible = useRef<Grain[]>([]);
  /** 今の `emphasized`。粒が動いている途中で変わっても、動きを止めない */
  const emphasis = useRef<string>(undefined);

  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    let frame = 0;

    const show = (grains: Grain[]) => {
      visible.current = grains;
      paint(context, grains, emphasis.current);
    };

    /** 動かさずに、置き終わった形を描く。 */
    const settle = () => {
      cancelAnimationFrame(frame);
      show(layout(fit(context)));
    };

    const move = () => {
      const box = fit(context);
      const flights = flightsBetween(visible.current, layout(box));
      const start = performance.now();
      const step = (now: number) => {
        const progress = (now - start) / DURATION_MS;
        if (progress >= 1) return settle();
        show(flights.map((flight) => inFlight(flight, progress, box.width)));
        frame = requestAnimationFrame(step);
      };
      step(start);
    };

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || visible.current.length === 0) settle();
    else move();

    const stopWatching = watchLook(context.canvas, settle);
    return () => {
      cancelAnimationFrame(frame);
      stopWatching();
    };
  }, [layout]);

  useEffect(() => {
    emphasis.current = emphasized;
    const context = canvas.current?.getContext("2d");
    if (context) paint(context, visible.current, emphasized);
  }, [emphasized]);

  return (
    <canvas ref={canvas} role="img" aria-label={label} className="block h-24 w-full @lg:h-32">
      {/* 見えないが、配色に合わせた色を、ここから読み取る */}
      {categories.map((name) => (
        <span key={name} data-category={name} className={categoryColor(name)} />
      ))}
    </canvas>
  );
}

/** 画面の細かさに合わせて、にじまない大きさにする。 */
function fit(context: CanvasRenderingContext2D): Box {
  const { canvas } = context;
  const { clientWidth: width, clientHeight: height } = canvas;
  const scale = window.devicePixelRatio;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  context.setTransform(scale, 0, 0, scale, 0, 0);
  return { width, height };
}

function paint(context: CanvasRenderingContext2D, grains: Grain[], emphasized?: string) {
  const { canvas } = context;
  const colors = new Map(
    [...canvas.querySelectorAll("span")].map((sample) => [
      sample.dataset.category,
      getComputedStyle(sample).color,
    ]),
  );
  context.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
  for (const { category, x, y, radius, opacity } of grains) {
    context.globalAlpha = emphasized && category !== emphasized ? FAINT : opacity;
    context.fillStyle = colors.get(category) ?? "";
    context.beginPath();
    context.arc(x, y, radius, 0, 2 * Math.PI);
    context.fill();
  }
}

/** 幅、細かさ、配色のどれかが変わったら知らせる。 */
function watchLook(canvas: HTMLCanvasElement, onChange: () => void): () => void {
  let width = canvas.clientWidth;
  const resized = new ResizeObserver(() => {
    // 見張り始めたときにも 1 度呼ばれる。そこで描き直すと、動きが止まってしまう
    if (canvas.clientWidth === width) return;
    width = canvas.clientWidth;
    onChange();
  });
  resized.observe(canvas);
  const themed = new MutationObserver(onChange);
  themed.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  const dark = window.matchMedia("(prefers-color-scheme: dark)");
  dark.addEventListener("change", onChange);

  // 拡大したときや、細かさの違う画面に移したときは、幅が同じでも、描き直さないとにじむ
  let density: MediaQueryList;
  const watchDensity = () => {
    density = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    density.addEventListener("change", refine, { once: true });
  };
  const refine = () => {
    onChange();
    watchDensity();
  };
  watchDensity();

  return () => {
    resized.disconnect();
    themed.disconnect();
    dark.removeEventListener("change", onChange);
    density.removeEventListener("change", refine);
  };
}
