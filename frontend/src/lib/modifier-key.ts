"use client";

import { useSyncExternalStore } from "react";

const NEVER = () => () => {};
const read = () => (navigator.platform.startsWith("Mac") ? "⌘" : "Ctrl");

/** 近道に使う修飾キーの名前。使っている OS は、サーバーでは分からないので、JavaScript が動くまでは答えない。 */
export const useModifierKey = () => useSyncExternalStore(NEVER, read, () => undefined);
