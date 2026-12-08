"use client";

import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";

interface PanelResizerProps {
  /** Current width of the panel on the left, in px. */
  value: number;
  min: number;
  max: number;
  /** Called with the new left width (already kept inside min/max). */
  onChange: (width: number) => void;
  /** Double-click: go back to the default width. */
  onReset?: () => void;
  /** Tells the parent a drag started/ended (to turn off width animations). */
  onDraggingChange?: (dragging: boolean) => void;
  className?: string;
}

const KEY_STEP = 16;

/**
 * Vertical drag handle placed between two side-by-side panels.
 * Works with mouse, touch, pen (pointer events) and keyboard (arrow keys).
 */
export function PanelResizer({
  value,
  min,
  max,
  onChange,
  onReset,
  onDraggingChange,
  className = "",
}: PanelResizerProps) {
  const [dragging, setDragging] = useState(false);
  // Distance between the pointer and the panel edge when the drag starts,
  // so the panel does not "jump" to the pointer.
  const dragRef = useRef<{ startX: number; startWidth: number } | null>(null);

  const clamp = (w: number) => Math.round(Math.min(Math.max(w, min), max));

  const setBodyDragStyle = (on: boolean) => {
    document.body.style.cursor = on ? "col-resize" : "";
    document.body.style.userSelect = on ? "none" : "";
  };

  // If the handle is removed during a drag (e.g. a panel is hidden),
  // undo the drag state so the page is not left stuck.
  const onDraggingChangeRef = useRef(onDraggingChange);
  useEffect(() => {
    onDraggingChangeRef.current = onDraggingChange;
  });
  useEffect(() => {
    return () => {
      if (!dragRef.current) return;
      dragRef.current = null;
      setBodyDragStyle(false);
      onDraggingChangeRef.current?.(false);
    };
  }, []);

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { startX: e.clientX, startWidth: value };
    setDragging(true);
    onDraggingChange?.(true);
    setBodyDragStyle(true);
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    onChange(clamp(drag.startWidth + e.clientX - drag.startX));
  };

  const endDrag = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragging(false);
    onDraggingChange?.(false);
    setBodyDragStyle(false);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? KEY_STEP * 4 : KEY_STEP;
    let next: number | null = null;
    if (e.key === "ArrowLeft") next = value - step;
    else if (e.key === "ArrowRight") next = value + step;
    else if (e.key === "Home") next = min;
    else if (e.key === "End") next = max;
    else if (e.key === "Enter" && onReset) {
      e.preventDefault();
      onReset();
      return;
    }
    if (next === null) return;
    e.preventDefault();
    onChange(clamp(next));
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize editor and preview"
      aria-valuenow={Math.round(value)}
      aria-valuemin={Math.round(min)}
      aria-valuemax={Math.round(max)}
      tabIndex={0}
      title="Drag to resize · double-click to reset"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onDoubleClick={onReset}
      onKeyDown={onKeyDown}
      className={`group relative flex w-3 shrink-0 cursor-col-resize touch-none items-center justify-center rounded-full outline-none ${className}`}
    >
      <span
        aria-hidden="true"
        className={`h-12 w-1 rounded-full transition-[background-color,height] duration-200 group-hover:h-20 group-hover:bg-mh-accent/60 group-focus-visible:h-20 group-focus-visible:bg-mh-accent ${
          dragging ? "h-20 bg-mh-accent" : "bg-mh-line"
        }`}
      />
    </div>
  );
}
