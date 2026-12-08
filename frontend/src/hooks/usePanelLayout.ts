"use client";

import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "mh.builder.layout";

export const DEFAULT_LEFT_WIDTH = 560;
export const MIN_LEFT_WIDTH = 380;
export const MIN_RIGHT_WIDTH = 420;

export interface PanelLayout {
  leftWidth: number;
  leftOpen: boolean;
  rightOpen: boolean;
}

const DEFAULT_LAYOUT: PanelLayout = {
  leftWidth: DEFAULT_LEFT_WIDTH,
  leftOpen: true,
  rightOpen: true,
};

function readStoredLayout(): PanelLayout | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PanelLayout>;
    const layout: PanelLayout = {
      leftWidth:
        typeof parsed.leftWidth === "number" && Number.isFinite(parsed.leftWidth)
          ? parsed.leftWidth
          : DEFAULT_LEFT_WIDTH,
      leftOpen: parsed.leftOpen !== false,
      rightOpen: parsed.rightOpen !== false,
    };
    // Never restore a layout with both panels hidden.
    if (!layout.leftOpen && !layout.rightOpen) layout.rightOpen = true;
    return layout;
  } catch {
    return null;
  }
}

/** Keeps a width inside the allowed range for the given container width. */
export function clampLeftWidth(width: number, containerWidth: number): number {
  const max = Math.max(MIN_LEFT_WIDTH, containerWidth - MIN_RIGHT_WIDTH);
  return Math.round(Math.min(Math.max(width, MIN_LEFT_WIDTH), max));
}

/**
 * Builder panel layout: editor width and which panels are open.
 * Saved in localStorage so it stays the same after a reload.
 */
export function usePanelLayout() {
  // null = saved layout not read yet. Using state (not a ref) for this keeps
  // React StrictMode's double effect run from saving defaults over it.
  const [stored, setLayout] = useState<PanelLayout | null>(null);
  const layout = stored ?? DEFAULT_LAYOUT;

  // Read saved layout after mount (localStorage is not available on the server).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time restore after mount
    setLayout(readStoredLayout() ?? DEFAULT_LAYOUT);
  }, []);

  useEffect(() => {
    if (!stored) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
    } catch {
      // ignore storage failures (private mode, quota)
    }
  }, [stored]);

  const toggleLeft = useCallback(() => {
    setLayout((current) => {
      const prev = current ?? DEFAULT_LAYOUT;
      const leftOpen = !prev.leftOpen;
      // Keep at least one panel visible.
      return { ...prev, leftOpen, rightOpen: leftOpen ? prev.rightOpen : true };
    });
  }, []);

  const toggleRight = useCallback(() => {
    setLayout((current) => {
      const prev = current ?? DEFAULT_LAYOUT;
      const rightOpen = !prev.rightOpen;
      return { ...prev, rightOpen, leftOpen: rightOpen ? prev.leftOpen : true };
    });
  }, []);

  const setLeftWidth = useCallback((leftWidth: number) => {
    setLayout((current) => {
      const prev = current ?? DEFAULT_LAYOUT;
      return prev.leftWidth === leftWidth ? prev : { ...prev, leftWidth };
    });
  }, []);

  const resetWidth = useCallback(() => {
    setLayout((current) => ({
      ...(current ?? DEFAULT_LAYOUT),
      leftWidth: DEFAULT_LEFT_WIDTH,
    }));
  }, []);

  return { ...layout, toggleLeft, toggleRight, setLeftWidth, resetWidth };
}
