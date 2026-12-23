"use client";

import { useEffect, useRef } from "react";
import { categoryColor } from "../category";
import type { Box, Grain } from "./layout";

type GrainCanvasProps = {
  /** 図の大きさに合わせて、粒の位置を決める */
  layout: (box: Box) => Grain[];
  categories: string[];
  /** 図が伝えていること */
  label: string;
};

/** 粒の図。粒が多いので、1 つずつ要素にせずに、canvas に描く。 */
export function GrainCanvas({ layout, categories, label }: GrainCanvasProps) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;

    const draw = () => paint(context, layout(fit(context)));
    draw();
    return watchLook(context.canvas, draw);
  }, [layout]);

  return (
    <canvas ref={canvas} role="img" aria-label={label} className="block h-36 w-full">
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

function paint(context: CanvasRenderingContext2D, grains: Grain[]) {
  const { canvas } = context;
  const colors = new Map(
    [...canvas.querySelectorAll("span")].map((sample) => [
      sample.dataset.category,
      getComputedStyle(sample).color,
    ]),
  );
  context.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
  for (const { category, x, y, radius, opacity } of grains) {
    context.globalAlpha = opacity;
    context.fillStyle = colors.get(category) ?? "";
    context.beginPath();
    context.arc(x, y, radius, 0, 2 * Math.PI);
    context.fill();
  }
}

/** 幅か配色が変わったら知らせる。 */
function watchLook(canvas: HTMLCanvasElement, onChange: () => void): () => void {
  let width = canvas.clientWidth;
  const resized = new ResizeObserver(() => {
    // 見張り始めたときにも 1 度呼ばれる
    if (canvas.clientWidth === width) return;
    width = canvas.clientWidth;
    onChange();
  });
  resized.observe(canvas);
  const themed = new MutationObserver(onChange);
  themed.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  const dark = window.matchMedia("(prefers-color-scheme: dark)");
  dark.addEventListener("change", onChange);
  return () => {
    resized.disconnect();
    themed.disconnect();
    dark.removeEventListener("change", onChange);
  };
}
