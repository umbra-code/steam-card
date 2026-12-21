"use client";

import { useEffect, useRef, type RefObject } from "react";

export type GestureTarget = "card" | "bg";

export interface GestureHandlers {
  /** false while recording, so nothing moves mid-video */
  enabled: () => boolean;
  /** is this canvas point on the card? */
  hitCard: (px: number, py: number) => boolean;
  hasBackground: () => boolean;
  /** dx/dy in canvas pixels */
  pan: (target: GestureTarget, dx: number, dy: number) => void;
  zoom: (target: GestureTarget, factor: number) => void;
  reset: (target: GestureTarget) => void;
  onInteract: () => void;
}

const DOUBLE_TAP_MS = 320;
const TAP_SLOP = 8; // px a tap may move and still count as a tap

/**
 * Direct manipulation on the preview canvas. Whatever is under the finger when the
 * gesture starts is what it acts on: the card if it lands on the card, otherwise
 * the background.
 * - drag (1 finger / mouse): move it
 * - pinch (2 fingers) or ctrl + wheel (trackpad pinch): resize / zoom it
 * - double tap / double click: back to the format's default
 */
export function usePreviewGestures(canvasRef: RefObject<HTMLCanvasElement | null>, handlers: GestureHandlers) {
  // keep handlers fresh without re-binding listeners on every render
  const h = useRef(handlers);
  useEffect(() => {
    h.current = handlers;
  });

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const pointers = new Map<number, { x: number; y: number }>();
    let target: GestureTarget | null = null;
    let pinchDist = 0;
    let pinched = false;
    let travel = 0;
    let lastTap = { t: 0, x: 0, y: 0, target: null as GestureTarget | null };

    // canvas pixels per CSS pixel (the preview is scaled down)
    const ratio = () => el.width / el.getBoundingClientRect().width;
    const toCanvas = (cx: number, cy: number) => {
      const r = el.getBoundingClientRect();
      const k = el.width / r.width;
      return { x: (cx - r.left) * k, y: (cy - r.top) * k };
    };
    const targetAt = (cx: number, cy: number): GestureTarget | null => {
      const p = toCanvas(cx, cy);
      if (h.current.hitCard(p.x, p.y)) return "card";
      return h.current.hasBackground() ? "bg" : null;
    };
    const spread = () => {
      const [a, b] = [...pointers.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };

    const down = (e: PointerEvent) => {
      if (!h.current.enabled() || (e.pointerType === "mouse" && e.button !== 0)) return;
      if (pointers.size === 0) {
        target = targetAt(e.clientX, e.clientY);
        if (!target) return;
        travel = 0;
        pinched = false;
      }
      el.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        pinchDist = spread();
        pinched = true;
      }
    };

    const move = (e: PointerEvent) => {
      const p = pointers.get(e.pointerId);
      if (!p || !target) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      if (pointers.size === 1 && !pinched) {
        travel += Math.abs(dx) + Math.abs(dy);
        if (travel < TAP_SLOP) return;
        const k = ratio();
        h.current.pan(target, dx * k, dy * k);
        h.current.onInteract();
      } else if (pointers.size === 2) {
        const d = spread();
        if (pinchDist > 0 && d > 0) {
          h.current.zoom(target, d / pinchDist);
          h.current.onInteract();
        }
        pinchDist = d;
      }
    };

    const up = (e: PointerEvent) => {
      if (!pointers.delete(e.pointerId)) return;
      if (pointers.size < 2) pinchDist = 0;
      if (pointers.size > 0) return;
      const t = target;
      target = null;
      if (!t || pinched || travel >= TAP_SLOP) return;
      const now = performance.now();
      const near = Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30;
      if (now - lastTap.t < DOUBLE_TAP_MS && near && lastTap.target === t) {
        h.current.reset(t);
        lastTap = { t: 0, x: 0, y: 0, target: null };
      } else {
        lastTap = { t: now, x: e.clientX, y: e.clientY, target: t };
      }
    };

    const wheel = (e: WheelEvent) => {
      // trackpad pinch arrives as ctrl + wheel; plain wheel keeps scrolling the page
      if (!e.ctrlKey || !h.current.enabled()) return;
      const t = targetAt(e.clientX, e.clientY);
      if (!t) return;
      e.preventDefault();
      h.current.zoom(t, Math.exp(-e.deltaY * 0.01));
      h.current.onInteract();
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
