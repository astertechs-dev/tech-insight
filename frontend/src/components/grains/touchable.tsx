"use client";

import {
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { type Figure, type Grain, grainAt } from "./layout";

/** 粒からこの px まで離れていても、触れたとみなす。指は、粒よりずっと太い */
const REACH = { mouse: 12, finger: 24 };
/** マウスは、この ms だけ止まったら、触れたとみなす。通り過ぎるだけで、まわりのボタンを吹き出しで覆わないようにする */
const REST_MS = 120;
/** 吹き出しの幅。図のほうが狭ければ、図の幅にする */
const TIP_WIDTH = 304;
/** 図の上に、この px の空きがなければ、吹き出しを下に出す。上に留まる入力欄に隠れないようにする */
const ROOM_ABOVE = 180;

type TouchableProps = {
  /** 粒の置き方。図と同じものを渡す */
  layout: Figure["layout"];
  /** 触れた粒の代わりに指すもの。省くと、触れた粒を指す */
  standIn?: (touched: Grain, grains: Grain[]) => Grain;
  /** 指している粒が何かを伝えるもの。押すと移るところへのリンクを、1 つ置く */
  describe: (pointed: Grain) => ReactNode;
  /** 粒の図 */
  children: (pointed: Grain | undefined) => ReactNode;
};

type Pointed = Pick<TouchableProps, "layout"> & {
  grain: Grain;
  /** 吹き出しの左端 */
  left: number;
  /** 吹き出しの、粒に近いほうの端。粒の山を隠さないところに置く */
  edge: number;
  side: "above" | "below";
};

type Point = { clientX: number; clientY: number };

/**
 * 粒の図に触れると、触れた粒が何かを、吹き出しで伝える。
 *
 * マウスなら、止めると出て、押すと吹き出しのリンクへ移る。指なら、触れると出て、吹き出しを押すと移る。
 * どちらも近道である。同じことが、一覧と、図の下の件数でもできるので、キーボードでは触れられなくてよい。
 */
export function Touchable({ layout, standIn, describe, children }: TouchableProps) {
  const tip = useRef<HTMLDivElement>(null);
  /** 図に置いた粒。触れるたびに置き直すと重いので、置き方と幅が同じなら、使い回す */
  const placed = useRef<{ layout: unknown; width: number; grains: Grain[] }>(null);
  const byFinger = useRef(false);
  /** 押し終えたところ。続けて届く `click` の位置は、端数が切り捨てられている */
  const released = useRef<Point>(null);
  const resting = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [last, setPointed] = useState<Pointed>();
  // 粒が並び直したら、前に触れた粒は、もうそこにない
  const pointed = last?.layout === layout ? last : undefined;
  const shown = pointed !== undefined;

  useEffect(() => {
    if (!shown) return;
    const hide = (event: Event) => {
      const outside = !tip.current?.parentElement?.contains(event.target as Node);
      if (event instanceof KeyboardEvent ? event.key === "Escape" : outside) setPointed(undefined);
    };
    document.addEventListener("keydown", hide);
    document.addEventListener("pointerdown", hide);
    return () => {
      document.removeEventListener("keydown", hide);
      document.removeEventListener("pointerdown", hide);
    };
  }, [shown]);

  /** 触れているところの粒と、それを指す吹き出しの置き場所を答える。 */
  function find(box: Element, at: Point, reach: number): Pointed | undefined {
    const frame = box.getBoundingClientRect();
    // 図と同じ測り方をしないと、端数の分だけ、粒の置き方がずれる
    const { clientWidth: width, clientHeight: height } = box;
    if (placed.current?.layout !== layout || placed.current.width !== width) {
      placed.current = { layout, width, grains: layout({ width, height }) };
    }
    const { grains } = placed.current;
    const point = { x: at.clientX - frame.left, y: at.clientY - frame.top };
    const touched = grainAt(grains, point, reach);
    if (!touched) return;

    const grain = standIn?.(touched, grains) ?? touched;
    const left = Math.max(0, Math.min(grain.x - TIP_WIDTH / 2, width - TIP_WIDTH));
    const covered = grains.filter(({ x }) => x >= left && x <= left + TIP_WIDTH);
    const roof = Math.min(...covered.map(({ y, radius }) => y - radius));
    return frame.top + roof < ROOM_ABOVE
      ? { layout, grain, left, edge: height, side: "below" }
      : { layout, grain, left, edge: roof, side: "above" };
  }

  const inTip = (event: MouseEvent) => tip.current?.contains(event.target as Node);

  function hover(event: PointerEvent<HTMLDivElement>) {
    clearTimeout(resting.current);
    if (event.pointerType === "touch" || inTip(event)) return;
    const found = find(event.currentTarget, event, REACH.mouse);
    event.currentTarget.style.cursor = found ? "pointer" : "";
    // 粒のないところで止まっても残し、吹き出しまでたどれるようにする
    if (found) resting.current = setTimeout(() => setPointed(found), REST_MS);
  }

  function leave(event: PointerEvent) {
    clearTimeout(resting.current);
    if (event.pointerType !== "touch") setPointed(undefined);
  }

  function press(event: MouseEvent<HTMLDivElement>) {
    // 端数のない位置で探すと、画面を拡大しているときに、指していた粒の隣に当たることがある
    const at = released.current ?? event;
    released.current = null;
    if (inTip(event)) return;
    clearTimeout(resting.current);
    if (byFinger.current) return setPointed(find(event.currentTarget, at, REACH.finger));
    const found = find(event.currentTarget, at, REACH.mouse);
    if (!found) return;
    // 止まる前に押しても、前に止まった粒ではなく、押した粒のリンクへ移る
    flushSync(() => setPointed(found));
    // 新しいタブで開くために一緒に押したキーも、リンクに伝える
    const { ctrlKey, metaKey, shiftKey, altKey } = event;
    const keys = { ctrlKey, metaKey, shiftKey, altKey };
    const click = new window.MouseEvent("click", { bubbles: true, cancelable: true, ...keys });
    tip.current?.querySelector("a")?.dispatchEvent(click);
  }

  return (
    <div
      onPointerDown={(event) => void (byFinger.current = event.pointerType === "touch")}
      onPointerUp={({ clientX, clientY }) => void (released.current = { clientX, clientY })}
      onPointerMove={hover}
      onPointerLeave={leave}
      onClick={press}
      className={`relative ${shown ? "z-10" : "z-0"}`}
    >
      {children(pointed?.grain)}
      {pointed && (
        <>
          <Pin {...pointed} />
          <div
            ref={tip}
            style={{ left: pointed.left, top: pointed.edge, width: TIP_WIDTH }}
            // 粒との間も吹き出しの一部にして、途中で消えずに、粒からたどれるようにする
            className={`absolute max-w-full ${pointed.side === "above" ? "-translate-y-full pb-3" : "pt-3"}`}
          >
            <div className="relative rounded-card bg-popover px-3.5 py-3 text-ink shadow-popover inset-ring inset-ring-line-strong">
              {describe(pointed.grain)}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** 指している粒を囲む輪と、吹き出しまでの線。 */
function Pin({ grain: { x, y, radius }, edge, side }: Pointed) {
  const [from, to] = side === "above" ? [edge - 12, y - radius] : [y + radius, edge + 12];
  return (
    <>
      <span
        aria-hidden
        style={{ left: x, top: from, height: to - from }}
        className="pointer-events-none absolute w-px bg-ink-faint"
      />
      <span
        aria-hidden
        style={{ left: x, top: y, width: 2 * radius, height: 2 * radius }}
        className="pointer-events-none absolute -translate-1/2 rounded-full outline-2 outline-offset-1 outline-ink"
      />
    </>
  );
}
