"use client";

import { useEffect, useRef, type RefObject } from "react";
import { panBackground, zoomBackground, type CardOptions, type Drawable } from "@/lib/render";

type SetOpts = (fn: (o: CardOptions) => CardOptions) => void;

const DOUBLE_TAP_MS = 320;
const TAP_SLOP = 8; // px a tap may move and still count as a tap

/**
 * Direct manipulation of the background on the preview canvas:
 * - drag (1 finger / mouse): move the framing
 * - pinch (2 fingers) or ctrl + wheel (trackpad pinch): zoom
 * - double tap / double click: back to the format's default framing
 */
export function useBackgroundGestures(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  getBackground: () => Drawable | null,
  setOpts: SetOpts,
  onReset: () => void,
  onInteract: () => void,
) {
  // keep callbacks fresh without re-binding listeners on every render
  const cb = useRef({ getBackground, setOpts, onReset, onInteract });
  useEffect(() => {
    cb.current = { getBackground, setOpts, onReset, onInteract };
  });

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const pointers = new Map<number, { x: number; y: number }>();
    let pinchDist = 0;
    let pinched = false;
    let travel = 0;
    let lastTap = { t: 0, x: 0, y: 0 };

    // canvas pixels per CSS pixel (the preview is scaled down)
    const ratio = () => el.width / el.getBoundingClientRect().width;
    const spread = () => {
      const [a, b] = [...pointers.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };

    const down = (e: PointerEvent) => {
      if (!cb.current.getBackground() || (e.pointerType === "mouse" && e.button !== 0)) return;
      el.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) {
        travel = 0;
        pinched = false;
      }
      if (pointers.size === 2) {
        pinchDist = spread();
        pinched = true;
      }
    };

    const move = (e: PointerEvent) => {
      const p = pointers.get(e.pointerId);
      const bg = cb.current.getBackground();
      if (!p || !bg) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      if (pointers.size === 1 && !pinched) {
        travel += Math.abs(dx) + Math.abs(dy);
        if (travel < TAP_SLOP) return;
        const k = ratio();
        cb.current.setOpts((o) => ({ ...o, ...panBackground(o, bg, dx * k, dy * k) }));
        cb.current.onInteract();
      } else if (pointers.size === 2) {
        const d = spread();
        if (pinchDist > 0 && d > 0) {
          const factor = d / pinchDist;
          cb.current.setOpts((o) => ({ ...o, ...zoomBackground(o, factor) }));
          cb.current.onInteract();
        }
        pinchDist = d;
      }
    };

    const up = (e: PointerEvent) => {
      if (!pointers.delete(e.pointerId)) return;
      if (pointers.size < 2) pinchDist = 0;
      if (pointers.size > 0 || pinched || travel >= TAP_SLOP) return;
      const now = performance.now();
      const near = Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30;
      if (now - lastTap.t < DOUBLE_TAP_MS && near) {
        cb.current.onReset();
        lastTap = { t: 0, x: 0, y: 0 };
      } else {
        lastTap = { t: now, x: e.clientX, y: e.clientY };
      }
    };

    const wheel = (e: WheelEvent) => {
      // trackpad pinch arrives as ctrl + wheel; plain wheel keeps scrolling the page
      if (!e.ctrlKey || !cb.current.getBackground()) return;
      e.preventDefault();
      const factor = Math.exp(-e.deltaY * 0.01);
      cb.current.setOpts((o) => ({ ...o, ...zoomBackground(o, factor) }));
      cb.current.onInteract();
    };

    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("wheel", wheel);
    };
  }, [canvasRef]);
}
