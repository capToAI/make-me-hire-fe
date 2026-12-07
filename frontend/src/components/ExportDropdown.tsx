"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Download, FileText, Loader2, Printer } from "lucide-react";
import { exportResumeToPdf, printResumePages } from "@/lib/pdfExport";
import type { ResumeState } from "@/lib/types";

interface ExportDropdownProps {
  state: ResumeState;
  pageFormat?: "letter" | "a4";
  containerRef?: React.RefObject<HTMLDivElement | null>;
  customFileName?: string;
}

export function ExportDropdown({
  state,
  pageFormat = "letter",
  containerRef,
  customFileName,
}: ExportDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const getSafeFileName = () => {
    if (customFileName) {
      return customFileName.endsWith(".pdf") ? customFileName : `${customFileName}.pdf`;
    }
    const basicSection = Object.values(state.sections).find(
      (s) => s.type === "basic"
    );
    const fullName =
      (basicSection?.data as { name?: string } | undefined)?.name?.trim() || "";
    return fullName
      ? `${fullName.replace(/[^a-zA-Z0-9_-]/g, "_")}_Resume.pdf`
      : "Resume.pdf";
  };

  const handleDownloadPdf = async () => {
    try {
      setIsExporting(true);
      setIsOpen(false);
      const safeFileName = getSafeFileName();
      await exportResumeToPdf(pageFormat, safeFileName, containerRef?.current);
    } catch (error) {
      console.error("PDF generation error:", error);
      handlePrint();
    } finally {
      setIsExporting(false);
    }
  };

  const handlePrint = () => {
    setIsOpen(false);
    const safeFileName = getSafeFileName();
    if (containerRef?.current) {
      const pageElements = containerRef.current.querySelectorAll<HTMLElement>(
        ".preview-scale .resume-page"
      );
      if (pageElements.length > 0) {
        printResumePages(Array.from(pageElements), pageFormat, safeFileName);
        return;
      }
    }
    window.print();
  };

  return (
    <div className="relative inline-block text-left" ref={dropdownRef}>
      {/* Download Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        disabled={isExporting}
        className="inline-flex min-h-11 items-center gap-2 rounded-full bg-mh-accent px-5 text-[15px] font-bold text-white shadow-[0_2px_6px_rgba(191,55,24,0.25)] transition-colors duration-200 hover:bg-mh-accent-hover active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
        title="Export or print your resume"
        aria-expanded={isOpen}
        aria-haspopup="true"
      >
        {isExporting ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          <Download className="h-4 w-4" aria-hidden="true" />
        )}
        <span>{isExporting ? "Exporting…" : "Download"}</span>
        <ChevronDown
          aria-hidden="true"
          className={`h-4 w-4 transition-transform duration-150 ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div className="absolute right-0 top-full mt-1.5 w-44 rounded-[18px] border border-mh-line-soft bg-white p-1.5 shadow-mh-lift overflow-hidden z-50 animate-in fade-in zoom-in-95 duration-100">
          <div className="flex flex-col">
            {/* PDF Option */}
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 text-sm font-semibold text-mh-ink hover:bg-mh-soft transition-colors text-left cursor-pointer"
            >
              <FileText className="h-4 w-4 shrink-0 text-mh-accent" aria-hidden="true" />
              <span>PDF</span>
            </button>

            {/* Print Option */}
            <button
              type="button"
              onClick={handlePrint}
              className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 text-sm font-semibold text-mh-ink hover:bg-mh-soft transition-colors text-left cursor-pointer"
            >
              <Printer className="h-4 w-4 shrink-0 text-mh-accent" aria-hidden="true" />
              <span>Print</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
