"use client";

import { useEffect, useState } from "react";

import { deleteResumeRecord, fetchUserResumes } from "@/lib/api";
import type { ResumeListItem } from "@/lib/types";

import { CreateResumeModal } from "./CreateResumeModal";
import { DashboardHeader } from "./DashboardHeader";
import {
  DashboardEmpty,
  DashboardError,
  DashboardNoMatch,
  DashboardSkeleton,
} from "./DashboardStates";
import { DeleteConfirmationModal } from "./DeleteConfirmationModal";
import { ResumeCard } from "./ResumeCard";

export function ResumeListDashboard() {
  const [resumes, setResumes] = useState<ResumeListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  // Modals state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createModalMode, setCreateModalMode] = useState<"blank" | "import">("blank");
  const [resumeToDelete, setResumeToDelete] = useState<ResumeListItem | null>(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

  const loadResumes = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetchUserResumes();
      if (res.success && res.data) {
        setResumes(res.data);
      } else {
        setError(res.error || "Unable to load resumes.");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load resumes";
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadResumes();
  }, []);

  const handleOpenCreateModal = (mode: "blank" | "import" = "blank") => {
    setCreateModalMode(mode);
    setIsCreateModalOpen(true);
  };

  const handleDeletePrompt = (resume: ResumeListItem) => {
    setResumeToDelete(resume);
    setIsDeleteModalOpen(true);
  };

  const handleConfirmDelete = async (resumeId: string) => {
    const res = await deleteResumeRecord(resumeId);
    if (!res.success) {
      throw new Error(res.error || "Could not delete resume");
    }
    // Remove from local state immediately
    setResumes((prev) => prev.filter((r) => r.id !== resumeId));
  };

  // The dashboard only lists base resumes. Records without a type count as base.
  const baseResumeList = resumes.filter(
    (r) => (r.resumeType || "base") === "base",
  );

  const query = searchQuery.trim().toLowerCase();
  const filteredResumeList = query
    ? baseResumeList.filter(
        (r) =>
          (r.name && r.name.toLowerCase().includes(query)) ||
          (r.position && r.position.toLowerCase().includes(query)),
      )
    : baseResumeList;

  const renderContent = () => {
    if (isLoading) return <DashboardSkeleton />;
    if (baseResumeList.length === 0) {
      return (
        <DashboardEmpty
          onClickCreate={() => handleOpenCreateModal("blank")}
          onClickImport={() => handleOpenCreateModal("import")}
        />
      );
    }
    if (filteredResumeList.length === 0) {
      return (
        <DashboardNoMatch
          searchQuery={searchQuery}
          onClickClear={() => setSearchQuery("")}
        />
      );
    }
    return (
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-6">
        {filteredResumeList.map((resume) => (
          <ResumeCard
            key={resume.id}
            resume={resume}
            onDeleteClick={handleDeletePrompt}
          />
        ))}
      </ul>
    );
  };

  return (
    <section
      className="mx-auto w-full max-w-[1200px] px-4 pt-10 pb-12 sm:px-6"
      aria-label="My resumes"
    >
      <DashboardHeader
        resumeCount={baseResumeList.length}
        isLoading={isLoading}
        hasResumes={baseResumeList.length > 0}
        searchQuery={searchQuery}
        onChangeSearch={setSearchQuery}
        onClickCreate={() => handleOpenCreateModal("blank")}
      />

      {error && <DashboardError message={error} onClickRetry={loadResumes} />}

      {renderContent()}

      <CreateResumeModal
        isOpen={isCreateModalOpen}
        onClose={() => {
          setIsCreateModalOpen(false);
          loadResumes();
        }}
        initialMode={createModalMode}
      />

      <DeleteConfirmationModal
        resume={resumeToDelete}
        isOpen={isDeleteModalOpen}
        onClose={() => {
          setIsDeleteModalOpen(false);
          setResumeToDelete(null);
        }}
        onConfirm={handleConfirmDelete}
      />
    </section>
  );
}
