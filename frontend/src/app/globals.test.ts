import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const css = readFileSync(new URL("./globals.css", import.meta.url), "utf8");

/** 明るい配色と、暗い配色での色 */
function colorsOf(name: string): string[] {
  const value = RegExp(`--color-${name}: light-dark\\((.+?), (.+?)\\);`).exec(css);
  if (!value) throw new Error(`${name} という色がない`);
  return value.slice(1);
}

/** 2 つの色の、明るさの差。計算のしかたは、WCAG 2.2 が決めている */
function contrastOf(...colors: [string, string]): number {
  const [dark, light] = colors.map(luminanceOf).sort((a, b) => a - b);
  return (light! + 0.05) / (dark! + 0.05);
}

function luminanceOf(color: string): number {
  const [red, green, blue] = [1, 3, 5].map((at) => {
    const value = parseInt(color.slice(at, at + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
}

// 欄は、`panel` か `popover` の面で、`ground` の上に置く
it.each(["ground", "panel", "popover"])(
  "文字を書く欄の枠は、隣の面（%s）と 3:1 以上の差がある",
  (surface) => {
    colorsOf("line-field").forEach((line, theme) =>
      expect(contrastOf(line, colorsOf(surface)[theme]!)).toBeGreaterThanOrEqual(3),
    );
  },
);
