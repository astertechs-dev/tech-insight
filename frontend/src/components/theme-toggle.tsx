"use client";

import { Contrast } from "lucide-react";
import { oppositeTheme, parseTheme, THEME_COOKIE } from "@/lib/theme";
import { Button } from "./button";

const YEAR_IN_SECONDS = 365 * 24 * 60 * 60;

function toggleTheme() {
  const { dataset } = document.documentElement;
  const system = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  const next = oppositeTheme(parseTheme(dataset.theme), system);

  if (next) dataset.theme = next;
  else delete dataset.theme;
  document.cookie = `${THEME_COOKIE}=${next ?? ""}; path=/; max-age=${next ? YEAR_IN_SECONDS : 0}; samesite=lax`;
}

export function ThemeToggle() {
  return (
    <Button
      onClick={toggleTheme}
      aria-label="明るい配色と暗い配色を切り替える"
      title="配色を切り替える"
      look="quiet"
      square
      repeatable
    >
      <Contrast size={16} aria-hidden />
    </Button>
  );
}
