"use client";

// Creative product-display phase (Part 2): one gesture engine for the
// gallery stage and the fullscreen lightbox.
//  - Desktop (hover + fine pointer): magnifying lens that follows the
//    cursor at ~2x, resetting on mouse-leave.
//  - Touch: pinch to zoom (1x–4x), one-finger pan while zoomed,
//    double-tap toggles zoom at the tap point, horizontal swipe
//    changes slide while unzoomed, single tap is reported (the
//    gallery opens the lightbox; delayed just enough to tell it apart
//    from a double-tap).
// The stage uses `touch-action: pan-y` while unzoomed, so vertical
// page scroll stays native and only horizontal/pinch gestures reach
// us; while zoomed the caller switches to `touch-action: none` so
// panning works in every direction (double-tap exits).
// All transform math lives in lib/storefront-display.ts (unit-checked).

import { useCallback, useEffect, useRef, useState } from "react";

import {
  DOUBLE_TAP_ZOOM_SCALE,
  ZOOM_IDENTITY,
  clampZoom,
  hoverZoom,
  pinchScale,
  zoomToPoint,
  type ZoomState,
} from "@/lib/storefront-display";

interface UseZoomPanOptions {
  /** Gestures apply only while true (e.g. current slide is an image). */
  enabled: boolean;
  /** Desktop hover lens (gallery + lightbox). */
  hoverZoomEnabled?: boolean;
  /** RTL store: swipe left = next slide, swipe right = previous. */
  onSwipeNext?: () => void;
  onSwipePrev?: () => void;
  /** Single touch tap (not a double-tap, not while zoomed). */
  onTap?: () => void;
}

const SWIPE_MIN_PX = 40;
const TAP_MAX_PX = 10;
const TAP_MAX_MS = 300;
const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_MAX_PX = 48;
/** Wait this long after a tap before calling it a single tap. */
const SINGLE_TAP_DELAY_MS = 280;

export function useZoomPan({
  enabled,
  hoverZoomEnabled = true,
  onSwipeNext,
  onSwipePrev,
  onTap,
}: UseZoomPanOptions) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState<ZoomState>(ZOOM_IDENTITY);
  const [animating, setAnimating] = useState(false);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const callbacksRef = useRef({ onSwipeNext, onSwipePrev, onTap });
  callbacksRef.current = { onSwipeNext, onSwipePrev, onTap };

  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{
    startX: number;
    startY: number;
    startTime: number;
    startZoom: ZoomState;
    maxPointers: number;
    pinchStartDistance: number;
    pinchStartMid: { x: number; y: number };
  } | null>(null);
  const lastTap = useRef<{ time: number; x: number; y: number } | null>(null);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const animateTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hovering = useRef(false);

  const stageSize = () => {
    const rect = stageRef.current?.getBoundingClientRect();
    return rect
      ? { width: rect.width, height: rect.height, left: rect.left, top: rect.top }
      : null;
  };

  /** Smooth (transitioned) zoom change — double-tap, reset, hover in/out. */
  const animateTo = useCallback((next: ZoomState) => {
    setAnimating(true);
    setZoom(next);
    if (animateTimer.current) clearTimeout(animateTimer.current);
    animateTimer.current = setTimeout(() => setAnimating(false), 260);
  }, []);

  const reset = useCallback(() => {
    pointers.current.clear();
    gesture.current = null;
    hovering.current = false;
    if (tapTimer.current) clearTimeout(tapTimer.current);
    animateTo(ZOOM_IDENTITY);
  }, [animateTo]);

  // Leaving the image slide (video, spin, color remount) drops zoom.
  useEffect(() => {
    if (!enabled) reset();
  }, [enabled, reset]);

  useEffect(
    () => () => {
      if (tapTimer.current) clearTimeout(tapTimer.current);
      if (animateTimer.current) clearTimeout(animateTimer.current);
    },
    []
  );

  const toggleZoomAt = useCallback(
    (clientX: number, clientY: number) => {
      const size = stageSize();
      if (!size) return;
      if (zoomRef.current.scale > 1) {
        animateTo(ZOOM_IDENTITY);
      } else {
        animateTo(
          zoomToPoint(
            clientX - size.left,
            clientY - size.top,
            size.width,
            size.height,
            DOUBLE_TAP_ZOOM_SCALE
          )
        );
      }
    },
    [animateTo]
  );

  // ---- Desktop hover lens (mouse only; touch uses pointer events) ----
  const onMouseMove = (e: React.MouseEvent) => {
    if (!enabledRef.current || !hoverZoomEnabled) return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches)
      return;
    const size = stageSize();
    if (!size) return;
    const next = hoverZoom(
      e.clientX - size.left,
      e.clientY - size.top,
      size.width,
      size.height
    );
    if (!hovering.current) {
      hovering.current = true;
      animateTo(next); // ease in once, then follow the cursor directly
    } else {
      setZoom(next);
    }
  };

  const onMouseLeave = () => {
    if (!hovering.current) return;
    hovering.current = false;
    animateTo(ZOOM_IDENTITY);
  };

  // ---- Touch / pen gestures ----
  const onPointerDown = (e: React.PointerEvent) => {
    if (!enabledRef.current || e.pointerType === "mouse") return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    if (pointers.current.size === 1) {
      gesture.current = {
        startX: e.clientX,
        startY: e.clientY,
        startTime: Date.now(),
        startZoom: zoomRef.current,
        maxPointers: 1,
        pinchStartDistance: 0,
        pinchStartMid: { x: e.clientX, y: e.clientY },
      };
    } else if (pointers.current.size === 2 && gesture.current) {
      const [a, b] = Array.from(pointers.current.values());
      gesture.current.maxPointers = 2;
      gesture.current.startZoom = zoomRef.current;
      gesture.current.pinchStartDistance = Math.hypot(a.x - b.x, a.y - b.y);
      gesture.current.pinchStartMid = {
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2,
      };
      // A pinch is never a tap.
      if (tapTimer.current) clearTimeout(tapTimer.current);
      lastTap.current = null;
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!enabledRef.current || e.pointerType === "mouse") return;
    if (!pointers.current.has(e.pointerId) || !gesture.current) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const size = stageSize();
    if (!size) return;
    const g = gesture.current;

    if (pointers.current.size === 2) {
      const [a, b] = Array.from(pointers.current.values());
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const scale = pinchScale(
        g.startZoom.scale,
        g.pinchStartDistance,
        distance
      );
      setZoom(
        clampZoom(
          {
            scale,
            x: g.startZoom.x + (mid.x - g.pinchStartMid.x),
            y: g.startZoom.y + (mid.y - g.pinchStartMid.y),
          },
          size.width,
          size.height
        )
      );
    } else if (pointers.current.size === 1 && g.startZoom.scale > 1) {
      // Pan while zoomed.
      setZoom(
        clampZoom(
          {
            scale: g.startZoom.scale,
            x: g.startZoom.x + (e.clientX - g.startX),
            y: g.startZoom.y + (e.clientY - g.startY),
          },
          size.width,
          size.height
        )
      );
    }
  };

  const endPointer = (e: React.PointerEvent, cancelled: boolean) => {
    if (e.pointerType === "mouse") return;
    const wasTracked = pointers.current.delete(e.pointerId);
    const g = gesture.current;
    if (!wasTracked || !g) return;
    if (pointers.current.size > 0) {
      // One finger lifted mid-pinch: rebase the gesture on the
      // remaining finger so panning continues without a jump.
      const [remaining] = Array.from(pointers.current.values());
      g.startX = remaining.x;
      g.startY = remaining.y;
      g.startZoom = zoomRef.current;
      return;
    }
    gesture.current = null;
    if (cancelled || !enabledRef.current) return;

    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    const moved = Math.hypot(dx, dy);
    const duration = Date.now() - g.startTime;
    const wasZoomed = g.startZoom.scale > 1;

    // Swipe between slides only from the unzoomed state.
    if (
      g.maxPointers === 1 &&
      !wasZoomed &&
      Math.abs(dx) >= SWIPE_MIN_PX &&
      Math.abs(dx) > Math.abs(dy)
    ) {
      if (dx < 0) callbacksRef.current.onSwipeNext?.();
      else callbacksRef.current.onSwipePrev?.();
      lastTap.current = null;
      return;
    }

    // Tap / double-tap.
    if (g.maxPointers === 1 && moved <= TAP_MAX_PX && duration <= TAP_MAX_MS) {
      const now = Date.now();
      const prev = lastTap.current;
      if (
        prev &&
        now - prev.time <= DOUBLE_TAP_MS &&
        Math.hypot(e.clientX - prev.x, e.clientY - prev.y) <=
          DOUBLE_TAP_MAX_PX
      ) {
        if (tapTimer.current) clearTimeout(tapTimer.current);
        lastTap.current = null;
        toggleZoomAt(e.clientX, e.clientY);
        return;
      }
      lastTap.current = { time: now, x: e.clientX, y: e.clientY };
      // Single tap acts only when unzoomed (while zoomed, taps are
      // for double-tap-out; a stray tap must not open/close things).
      if (!wasZoomed && callbacksRef.current.onTap) {
        if (tapTimer.current) clearTimeout(tapTimer.current);
        tapTimer.current = setTimeout(() => {
          lastTap.current = null;
          callbacksRef.current.onTap?.();
        }, SINGLE_TAP_DELAY_MS);
      }
    }
  };

  const handlers = {
    onPointerDown,
    onPointerMove,
    onPointerUp: (e: React.PointerEvent) => endPointer(e, false),
    onPointerCancel: (e: React.PointerEvent) => endPointer(e, true),
    onMouseMove,
    onMouseLeave,
  };

  return {
    stageRef,
    zoom,
    zoomed: zoom.scale > 1,
    animating,
    handlers,
    reset,
    toggleZoomAt,
  };
}
