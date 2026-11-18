import { useLayoutEffect, type RefObject } from "react";
import type { TabId } from "../types";

const TAB_KEY = "TOMATO_CURRENT_TAB";
const SCROLL_PREFIX = "TOMATO_TAB_SCROLL_";

export function readRememberedTab(): TabId {
  try {
    const saved = sessionStorage.getItem(TAB_KEY);
    if (saved === "overview" || saved === "logs" || saved === "config" || saved === "guide" || saved === "firmware") return saved;
  } catch {
    // The page remains usable when browser storage is blocked.
  }
  return "overview";
}

/** Keep each browser tab's navigation and scroll position across refreshes. */
export function usePagePosition(tab: TabId, content: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const key = SCROLL_PREFIX + tab;
    let target = 0;
    try {
      sessionStorage.setItem(TAB_KEY, tab);
      const saved = Number(sessionStorage.getItem(key));
      if (Number.isFinite(saved) && saved >= 0) target = saved;
    } catch { /* Storage is optional. */ }

    const previousRestoration = history.scrollRestoration;
    history.scrollRestoration = "manual";
    let lastY = target;
    let restoring = target > 0;
    let saveTimer: ReturnType<typeof setTimeout> | undefined;
    let restoreTimer: ReturnType<typeof setTimeout> | undefined;
    let observer: ResizeObserver | undefined;

    const save = () => {
      try { sessionStorage.setItem(key, String(lastY)); } catch { /* Optional storage. */ }
    };
    const finishRestoring = () => {
      restoring = false;
      observer?.disconnect();
      clearTimeout(restoreTimer);
      lastY = window.scrollY;
      save();
    };
    const restore = () => {
      window.scrollTo({ top: target, left: 0, behavior: "instant" });
      if (Math.abs(window.scrollY - target) < 2) finishRestoring();
    };
    const onScroll = () => {
      if (restoring) return;
      lastY = window.scrollY;
      clearTimeout(saveTimer);
      saveTimer = setTimeout(save, 150);
    };
    const onIntent = () => {
      if (restoring) finishRestoring();
      else { lastY = window.scrollY; save(); }
    };
    const onPageHide = () => {
      if (!restoring) lastY = window.scrollY;
      save();
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("wheel", onIntent, { passive: true });
    window.addEventListener("touchstart", onIntent, { passive: true });
    window.addEventListener("pointerdown", onIntent, { passive: true });
    window.addEventListener("keydown", onIntent);
    // REST responses can make the page taller after the first layout.
    if (restoring) {
      if (typeof ResizeObserver !== "undefined") {
        observer = new ResizeObserver(() => { if (restoring) restore(); });
        observer.observe(content.current ?? document.body);
      }
      restoreTimer = setTimeout(finishRestoring, 8000);
    }
    restore();

    return () => {
      // Use the last observed position: the next tab's DOM can already have
      // changed the window height by the time React runs this cleanup.
      save();
      clearTimeout(saveTimer);
      clearTimeout(restoreTimer);
      observer?.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("wheel", onIntent);
      window.removeEventListener("touchstart", onIntent);
      window.removeEventListener("pointerdown", onIntent);
      window.removeEventListener("keydown", onIntent);
      history.scrollRestoration = previousRestoration;
    };
  }, [tab, content]);
}
