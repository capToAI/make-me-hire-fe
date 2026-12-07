"use client";

import type { ChangeEvent, DragEvent, RefObject } from "react";
import { ArrowRight, FileCheck, RefreshCw, UploadCloud, X } from "lucide-react";

import {
  mhErrorBoxClass,
  mhIconButtonClass,
  mhPrimaryButtonClass,
} from "@/components/ui/themeClasses";

interface CreateResumeImportPanelProps {
  fileInputRef: RefObject<HTMLInputElement | null>;
  selectedFile: File | null;
  isDragging: boolean;
  isLoading: boolean;
  loadingStep: string;
  errorMessage: string | null;
  onChangeFile: (e: ChangeEvent<HTMLInputElement>) => void;
  onDragOver: (e: DragEvent<HTMLDivElement>) => void;
  onDragLeave: (e: DragEvent<HTMLDivElement>) => void;
  onDrop: (e: DragEvent<HTMLDivElement>) => void;
  onClickRemoveFile: () => void;
  onClickImport: () => void;
}

export function CreateResumeImportPanel({
  fileInputRef,
  selectedFile,
  isDragging,
  isLoading,
  loadingStep,
  errorMessage,
  onChangeFile,
  onDragOver,
  onDragLeave,
  onDrop,
  onClickRemoveFile,
  onClickImport,
}: CreateResumeImportPanelProps) {
  const onClickDropZone = () => {
    if (!isLoading) fileInputRef.current?.click();
  };

  return (
    <div className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,application/pdf"
        onChange={onChangeFile}
        disabled={isLoading}
        className="hidden"
        id="modal-pdf-file-upload"
      />

      {!selectedFile ? (
        <div
          role="button"
          tabIndex={0}
          onClick={onClickDropZone}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onClickDropZone();
            }
          }}
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          onDrop={onDrop}
          className={`flex cursor-pointer select-none flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
            isDragging
              ? "border-mh-accent bg-mh-accent-tint"
              : "border-mh-field bg-mh-soft hover:bg-white"
          }`}
        >
          <UploadCloud className="h-8 w-8 text-mh-accent" aria-hidden="true" />
          <p className="text-[15px] font-semibold text-mh-ink">
            Click to browse or drag &amp; drop PDF resume
          </p>
          <p className="text-sm text-mh-muted">
            Our AI extracts your candidate name, position, and work history
          </p>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-mh-soft p-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-mh-accent text-white">
              <FileCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[15px] font-bold text-mh-ink">
                {selectedFile.name}
              </p>
              <p className="text-sm text-mh-muted">
                {(selectedFile.size / 1024).toFixed(1)} KB
              </p>
            </div>
          </div>

          {!isLoading && (
            <button
              type="button"
              onClick={onClickRemoveFile}
              className={mhIconButtonClass}
              title="Remove file"
              aria-label="Remove file"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {errorMessage && (
        <div role="alert" className={mhErrorBoxClass}>
          {errorMessage}
        </div>
      )}

      {/* Stays clickable without a file: the click shows a clear message */}
      <button
        type="button"
        onClick={onClickImport}
        disabled={isLoading}
        className={`${mhPrimaryButtonClass} w-full min-h-12`}
      >
        {isLoading ? (
          <>
            <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>{loadingStep || "Extracting & creating…"}</span>
          </>
        ) : (
          <>
            <span>
              {selectedFile ? "Extract & load into editor" : "Select PDF resume"}
            </span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </>
        )}
      </button>
    </div>
  );
}
