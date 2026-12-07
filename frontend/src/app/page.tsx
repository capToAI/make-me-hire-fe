"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";

import { AuthLoadingSkeleton } from "@/components/auth/AuthLoadingSkeleton";
import { CreateResumeModal } from "@/components/dashboard/CreateResumeModal";
import { ResumeListDashboard } from "@/components/dashboard/ResumeListDashboard";
import { EditorShowcase } from "@/components/landing/EditorShowcase";
import { FeatureTiles } from "@/components/landing/FeatureTiles";
import { HeroSection } from "@/components/landing/HeroSection";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { NoticeBanner } from "@/components/landing/NoticeBanner";

/** Turns a NextAuth `?error=` code into a message people can understand. */
const getAuthErrorMessage = (errorParam: string): string => {
  if (
    errorParam === "OAuthSignin" ||
    errorParam === "OAuthCallback" ||
    errorParam === "Callback"
  ) {
    return "Google sign-in was cancelled or encountered an issue. Please try signing in again.";
  }
  if (errorParam === "AccessDenied") {
    return "Access was denied. Please sign in with an authorized Google account.";
  }
  if (errorParam === "SignInRequired") {
    return "Please sign in with Google to access the resume builder.";
  }
  return "An error occurred while authenticating. Please try again.";
};

export default function LandingPage() {
  const { data: session, status } = useSession();

  const [authError, setAuthError] = useState<string | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createModalMode, setCreateModalMode] = useState<"blank" | "import">(
    "blank",
  );

  // Check URL query parameters for NextAuth error flags on mount
  useEffect(() => {
    if (typeof window === "undefined") return;

    const params = new URLSearchParams(window.location.search);
    const errorParam = params.get("error");
    if (!errorParam) return;

    const msg = getAuthErrorMessage(errorParam);
    // Clean URL parameters gracefully
    window.history.replaceState({}, document.title, window.location.pathname);
    setTimeout(() => setAuthError(msg), 0);
  }, []);

  const onClickNewResume = () => {
    setCreateModalMode("blank");
    setIsCreateModalOpen(true);
  };

  const user = status === "authenticated" ? (session?.user ?? null) : null;
  const isAuthenticated = !!user;
  const isLoading = status === "loading";

  const renderMain = () => {
    if (isLoading) {
      return (
        <div className="px-4 py-12 sm:px-6">
          <AuthLoadingSkeleton />
        </div>
      );
    }
    if (!isAuthenticated) {
      return (
        <>
          <HeroSection />
          <EditorShowcase />
          <FeatureTiles />
        </>
      );
    }
    return <ResumeListDashboard />;
  };

  return (
    <div className="mh-theme flex min-h-screen flex-col selection:bg-mh-accent selection:text-white">
      <LandingHeader
        isLoading={isLoading}
        user={user}
        onClickNewResume={onClickNewResume}
      />

      <main className="flex-1">
        {authError && (
          <div className="mx-auto w-full max-w-[1200px] px-4 pt-6 sm:px-6">
            <NoticeBanner
              variant="warning"
              title="Authentication Notice"
              message={authError}
              onClickDismiss={() => setAuthError(null)}
            />
          </div>
        )}

        {renderMain()}
      </main>

      <LandingFooter />

      {/* Create resume modal opened from the header "New resume" button */}
      <CreateResumeModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        initialMode={createModalMode}
      />
    </div>
  );
}
