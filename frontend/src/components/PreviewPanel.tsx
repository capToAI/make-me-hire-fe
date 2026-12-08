"use client";

import { useEffect, useRef, useState, useLayoutEffect, useMemo, type ReactNode } from "react";
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  FileText,
} from "lucide-react";
import { ExportDropdown } from "@/components/ExportDropdown";
import type { ResumeState } from "@/lib/types";
import {
  flattenStateToBlocks,
  paginateBlocks,
  PAGE_FORMATS,
  PageFormat,
  ResumeBlock,
} from "@/lib/pagination";
import {
  SingleBlockRenderer,
  PageBlocksRenderer,
} from "./preview/BlockRenderer";

export interface PreviewPanelProps {
  state: ResumeState;
  label?: string;
  badgeText?: string;
  badgeColor?: string;
  customFileName?: string;
  className?: string;
  initialFormat?: PageFormat;
  /** Optional extra controls shown at the right end of the toolbar. */
  toolbarEnd?: ReactNode;
}

export function PreviewPanel({
  state,
  label,
  badgeText,
  badgeColor,
  customFileName,
  className,
  initialFormat = "letter",
  toolbarEnd,
}: PreviewPanelProps) {
  const outerRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const sampleContentRef = useRef<HTMLDivElement>(null);

  // Resume document options & pagination state
  const [pageFormat, setPageFormat] = useState<PageFormat>(initialFormat);
  const [pages, setPages] = useState<ResumeBlock[][]>([[]]);
  const [heightsMap, setHeightsMap] = useState<Record<string, number>>({});
  const [maxPageHeight, setMaxPageHeight] = useState<number>(930);

  // Zoom & responsive width state
  const [zoomLevel, setZoomLevel] = useState<number>(1.0);
  const [outerWidth, setOuterWidth] = useState<number>(800);

  const format = PAGE_FORMATS[pageFormat];
  const blocks = useMemo(() => flattenStateToBlocks(state), [state]);

  // Step 1: Measure blocks off-screen whenever blocks or pageFormat change
  useLayoutEffect(() => {
    if (!measureRef.current || !sampleContentRef.current) return;

    // Measure printable area height with safety buffer for margin spacing
    const printableHeight = Math.max(
      600,
      (sampleContentRef.current.clientHeight || 930) - 24
    );
    setMaxPageHeight(printableHeight);

    // Measure block heights
    const newHeights: Record<string, number> = {};
    const elements = measureRef.current.querySelectorAll("[data-block-id]");
    elements.forEach((el) => {
      const id = el.getAttribute("data-block-id");
      if (id) {
        newHeights[id] = el.getBoundingClientRect().height;
      }
    });

    setHeightsMap(newHeights);
  }, [blocks, pageFormat]);

  // Step 2: Compute paginated pages whenever blocks, heightsMap, or maxPageHeight change
  useEffect(() => {
    if (blocks.length === 0) {
      setPages([[]]);
      return;
    }

    const computedPages = paginateBlocks(blocks, heightsMap, maxPageHeight);
    setPages(computedPages);
  }, [blocks, heightsMap, maxPageHeight]);

  // Step 3: Track available container width with ResizeObserver
  useEffect(() => {
    const outer = outerRef.current;
    if (!outer) return;

    const updateWidth = () => {
      if (outer.clientWidth > 0) {
        setOuterWidth(outer.clientWidth);
      }
    };

    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(outer);
    return () => ro.disconnect();
  }, []);

  // Calculate unscaled page dimensions
  const pageWidth = pageFormat === "letter" ? 816 : 794;
  const pageHeightPx = pageFormat === "letter" ? 1056 : 1123;
  const gapPx = 32;
  const numPages = Math.max(1, pages.length);
  const totalUnscaledHeight = pageHeightPx * numPages + gapPx * (numPages - 1);

  // Compute responsive auto-fit scale
  const paddingX = outerWidth < 640 ? 16 : 32;
  const usableWidth = Math.max(260, outerWidth - paddingX);
  const autoFitScale = Math.min(1.0, usableWidth / pageWidth);
  const scale = Math.max(0.2, autoFitScale * zoomLevel);

  const scaledWidth = Math.round(pageWidth * scale);
  const scaledHeight = Math.round(totalUnscaledHeight * scale);
  const pageClass = pageFormat === "letter" ? "resume-page-letter" : "resume-page-a4";

  // Handlers for zoom controls
  const handleZoomIn = () => setZoomLevel((z) => Math.min(2.0, +(z + 0.1).toFixed(1)));
  const handleZoomOut = () => setZoomLevel((z) => Math.max(0.4, +(z - 0.1).toFixed(1)));
  const handleZoomReset = () => setZoomLevel(1.0);

  return (
    <div
      ref={outerRef}
      className={`flex-1 min-w-0 min-h-0 flex flex-col bg-mh-line-soft overflow-hidden ${
        className ?? "lg:h-full"
      }`}
    >
      {/* Top Toolbar for Resume Preview Section */}
      <div className="mh-builder no-print bg-white border-b border-mh-line-soft px-3 sm:px-4 py-2 flex items-center justify-between gap-x-3 gap-y-2 z-10 select-none shrink-0 flex-wrap">
        {/* Left Group: Page Format & Page Count & Optional Label */}
        <div className="flex items-center gap-3">
          {label && (
            <div className="flex items-center gap-2 mr-1">
              <span className="text-sm font-bold text-mh-ink truncate">
                {label}
              </span>
              {badgeText && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold shrink-0 ${
                    badgeColor || "bg-mh-soft text-mh-ink"
                  }`}
                >
                  {badgeText}
                </span>
              )}
            </div>
          )}

          <div className="flex items-center gap-1.5">
            <span className="text-xs font-bold text-mh-muted uppercase tracking-wider hidden sm:inline">
              Format:
            </span>
            <div role="group" aria-label="Paper format" className="inline-flex gap-0.5 rounded-full bg-mh-soft p-[3px]">
              {(Object.keys(PAGE_FORMATS) as PageFormat[]).map((fmtKey) => {
                const isActive = pageFormat === fmtKey;
                return (
                  <button
                    key={fmtKey}
                    type="button"
                    onClick={() => setPageFormat(fmtKey)}
                    aria-pressed={isActive}
                    className={`min-h-[38px] px-4 text-sm font-semibold rounded-full transition-colors duration-200 cursor-pointer ${
                      isActive
                        ? "bg-white text-mh-accent-ink font-bold shadow-[0_1px_2px_rgba(18,38,58,0.15)]"
                        : "text-mh-muted hover:text-mh-ink"
                    }`}
                  >
                    {fmtKey.toUpperCase()}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-[13px] font-medium text-mh-muted">
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {numPages} {numPages === 1 ? "Page" : "Pages"}
            </span>
          </div>
        </div>

        {/* Right Group: Zoom Controls & Download Dropdown */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          <div className="inline-flex items-center rounded-full border border-mh-line bg-white">
            <button
              type="button"
              onClick={handleZoomOut}
              title="Zoom Out"
              aria-label="Zoom out"
              className="flex size-11 items-center justify-center rounded-full text-mh-muted hover:bg-mh-soft hover:text-mh-ink transition-colors cursor-pointer"
            >
              <ZoomOut className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="min-w-[48px] text-center text-[13px] font-bold text-mh-ink">
              {Math.round(scale * 100)}%
            </span>
            <button
              type="button"
              onClick={handleZoomIn}
              title="Zoom In"
              aria-label="Zoom in"
              className="flex size-11 items-center justify-center rounded-full text-mh-muted hover:bg-mh-soft hover:text-mh-ink transition-colors cursor-pointer"
            >
              <ZoomIn className="h-4 w-4" aria-hidden="true" />
            </button>
            {zoomLevel !== 1.0 && (
              <button
                type="button"
                onClick={handleZoomReset}
                title="Reset Zoom"
                aria-label="Reset zoom"
                className="flex size-11 items-center justify-center rounded-full text-mh-muted hover:bg-mh-soft hover:text-mh-accent transition-colors cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="h-6 w-px bg-mh-line hidden sm:block" />

          <ExportDropdown
            state={state}
            pageFormat={pageFormat}
            containerRef={outerRef}
            customFileName={customFileName}
          />
          {toolbarEnd}
        </div>
      </div>

      {/* Main Scrollable Container */}
      <div className="preview-scroll flex-1 min-h-0 w-full overflow-y-auto overflow-x-auto p-3 sm:p-6 lg:p-8 flex flex-col items-center">
        {/* Off-screen hidden measurement container */}
        <div
          ref={measureRef}
          aria-hidden="true"
          className="pointer-events-none fixed -left-[9999px] -top-[9999px] opacity-0"
          style={{
            width: format.widthCss,
            padding: "0.65in",
            fontFamily: "Arial, Helvetica, sans-serif",
            boxSizing: "border-box",
          }}
        >
          <div
            style={{
              height: format.heightCss,
              padding: "0.65in",
              boxSizing: "border-box",
            }}
          >
            <div ref={sampleContentRef} style={{ height: "100%" }} />
          </div>

          {blocks.map((block) => (
            <div key={block.id} data-block-id={block.id} style={{ display: "flow-root" }}>
              <SingleBlockRenderer block={block} isTopOfPage={false} />
            </div>
          ))}
        </div>

        {/* Scaled Preview Outer Box */}
        <div
          style={{
            width: `${scaledWidth}px`,
            height: `${scaledHeight}px`,
            minHeight: `${scaledHeight}px`,
          }}
          className="preview-outer mx-auto relative shrink-0 my-auto sm:my-0 transition-[width,height] duration-200 ease-out overflow-hidden print:static print:w-auto print:h-auto print:overflow-visible print:block"
        >
          {/* Scaled Transform Container */}
          <div
            style={{
              width: `${pageWidth}px`,
              transform: `scale(${scale})`,
              transformOrigin: "top left",
            }}
            className="preview-scale absolute top-0 left-0 print:static print:w-auto print:transform-none print:block"
          >
            <div ref={containerRef} className="flex flex-col items-center space-y-8 print:space-y-0 print:block">
              {blocks.length === 0 ? (
                <div
                  id="resume-page"
                  className={`resume-page ${pageClass} mx-auto bg-white p-[0.65in] shadow-lg flex items-center justify-center print:shadow-none print:m-0`}
                  style={{
                    width: format.widthCss,
                    height: format.heightCss,
                    fontFamily: "Arial, Helvetica, sans-serif",
                    boxSizing: "border-box",
                  }}
                >
                  <p className="text-center text-sm text-zinc-400">
                    Start filling in the form to see your resume take shape here.
                  </p>
                </div>
              ) : (
                pages.map((pageBlocks, pageIndex) => (
                  <div
                    key={pageIndex}
                    id={pageIndex === 0 ? "resume-page" : undefined}
                    className={`resume-page ${pageClass} relative mx-auto bg-white p-[0.65in] shadow-xl border border-zinc-200/80 overflow-hidden print:shadow-none print:border-none print:m-0 print:p-[0.65in] print:box-border print:overflow-hidden`}
                    style={{
                      width: format.widthCss,
                      height: format.heightCss,
                      fontFamily: "Arial, Helvetica, sans-serif",
                      boxSizing: "border-box",
                    }}
                  >
                    <PageBlocksRenderer blocks={pageBlocks} />

                    <div className="no-print print:hidden absolute bottom-2.5 right-3.5 text-[10px] font-semibold text-zinc-400 select-none bg-zinc-100/80 px-2 py-0.5 rounded-full border border-zinc-200/60">
                      Page {pageIndex + 1} of {pages.length}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}


