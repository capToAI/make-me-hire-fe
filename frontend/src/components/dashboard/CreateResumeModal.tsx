"use client";

import { useState, useRef, ChangeEvent, DragEvent } from "react";
import { useRouter } from "next/navigation";
import { FilePlus2, UploadCloud, X, Sparkles } from "lucide-react";

import { extractResumeFromPdf, createResumeRecord } from "@/lib/api";
import { createDefaultResume } from "@/lib/defaultResume";
import type { ResumeState } from "@/lib/types";
import { ModalShell } from "@/components/ui/ModalShell";
import { mhIconButtonClass } from "@/components/ui/themeClasses";

import { CreateResumeBlankPanel } from "./CreateResumeBlankPanel";
import { CreateResumeImportPanel } from "./CreateResumeImportPanel";

interface CreateResumeModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMode?: "blank" | "import";
}

type CreateMode = "blank" | "import";

const MODE_TABS: { id: CreateMode; label: string; Icon: typeof FilePlus2 }[] = [
  { id: "blank", label: "Blank canvas", Icon: FilePlus2 },
  { id: "import", label: "Import from PDF", Icon: UploadCloud },
];

export function CreateResumeModal({
  isOpen,
  onClose,
  initialMode = "blank",
}: CreateResumeModalProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<CreateMode>(initialMode);
  const [wasOpen, setWasOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Each time the modal opens, start in the mode the opener asked for
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) setMode(initialMode);
  }

  const validateAndSetFile = (file: File) => {
    setErrorMessage(null);
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setErrorMessage("Only PDF documents (.pdf) are supported.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setErrorMessage("File exceeds the 10MB limit.");
      return;
    }
    setSelectedFile(file);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      validateAndSetFile(e.target.files[0]);
    }
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!isLoading) setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (isLoading) return;
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      validateAndSetFile(e.dataTransfer.files[0]);
    }
  };

  const handleRemoveFile = () => {
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleChangeMode = (nextMode: CreateMode) => {
    setMode(nextMode);
    setErrorMessage(null);
  };

  // 1. Create Blank Resume
  const handleCreateBlank = async () => {
    setIsLoading(true);
    setErrorMessage(null);
    setLoadingStep("Creating new resume workspace…");

    try {
      const defaultData: ResumeState = createDefaultResume();
      const createRes = await createResumeRecord({
        name: "",
        position: "",
        data: defaultData,
      });

      if (!createRes.success || !createRes.data) {
        setErrorMessage(createRes.error || "Failed to create resume.");
        setIsLoading(false);
        setLoadingStep("");
        return;
      }

      onClose();
      router.push(`/builder?id=${encodeURIComponent(createRes.data.id)}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "An unexpected error occurred.";
      setErrorMessage(msg);
      setIsLoading(false);
      setLoadingStep("");
    }
  };

  // 2. Import and Extract from PDF
  const handleImportPdf = async () => {
    if (!selectedFile) {
      setErrorMessage("Please select a PDF resume file to import.");
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    setLoadingStep("Extracting candidate info with AI…");

    try {
      const extractRes = await extractResumeFromPdf(selectedFile);
      if (!extractRes.success || !extractRes.data) {
        setErrorMessage(extractRes.error || "Failed to extract resume from PDF.");
        setIsLoading(false);
        setLoadingStep("");
        return;
      }

      setLoadingStep("Persisting extracted resume to database…");
      const createRes = await createResumeRecord({
        data: extractRes.data,
      });

      if (!createRes.success || !createRes.data) {
        setErrorMessage(createRes.error || "Failed to save new resume.");
        setIsLoading(false);
        setLoadingStep("");
        return;
      }

      onClose();
      router.push(`/builder?id=${encodeURIComponent(createRes.data.id)}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "An unexpected error occurred.";
      setErrorMessage(msg);
      setIsLoading(false);
      setLoadingStep("");
    }
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      isBusy={isLoading}
      labelledBy="create-resume-title"
    >
      <div className="relative p-6 sm:p-7">
        <button
          type="button"
          onClick={onClose}
          disabled={isLoading}
          aria-label="Close"
          className={`${mhIconButtonClass} absolute top-3 right-3`}
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        {/* Header */}
        <div className="mb-5 flex items-center gap-4 pr-10">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-mh-accent-tint text-mh-accent">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2
              id="create-resume-title"
              className="font-display text-xl font-semibold text-mh-ink"
            >
              Create new resume
            </h2>
            <p className="text-sm text-mh-muted">
              Name &amp; role are automatically derived from your resume content
            </p>
          </div>
        </div>

        {/* Mode selector */}
        <div
          role="group"
          aria-label="How do you want to start?"
          className="mb-6 grid grid-cols-2 gap-1 rounded-full bg-mh-soft p-1"
        >
          {MODE_TABS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => handleChangeMode(id)}
              disabled={isLoading}
              aria-pressed={mode === id}
              className={`flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full px-3 text-sm font-bold transition-colors disabled:cursor-not-allowed ${
                mode === id
                  ? "bg-mh-ink text-white"
                  : "text-mh-muted hover:text-mh-ink"
              }`}
            >
              <Icon className="hidden h-4 w-4 sm:block" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {mode === "blank" ? (
          <CreateResumeBlankPanel
            isLoading={isLoading}
            loadingStep={loadingStep}
            errorMessage={errorMessage}
            onClickStart={handleCreateBlank}
          />
        ) : (
          <CreateResumeImportPanel
            fileInputRef={fileInputRef}
            selectedFile={selectedFile}
            isDragging={isDragging}
            isLoading={isLoading}
            loadingStep={loadingStep}
            errorMessage={errorMessage}
            onChangeFile={handleFileChange}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClickRemoveFile={handleRemoveFile}
            onClickImport={handleImportPdf}
          />
        )}
      </div>
    </ModalShell>
  );
}
