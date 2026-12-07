"use client";

import { useState, useRef, useEffect } from "react";
import { signOut } from "next-auth/react";
import { LogOut, ChevronDown, ShieldCheck } from "lucide-react";
import Image from "next/image";

interface UserMenuProps {
  user: {
    name?: string | null;
    email?: string | null;
    image?: string | null;
  };
}

// This menu is also used in the builder, ATS and tailor headers,
// so it uses a neutral look that fits on every page.
export function UserMenu({ user }: UserMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close menu on click outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }

    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const handleSignOut = async () => {
    try {
      setIsSigningOut(true);
      await signOut({ callbackUrl: "/" });
      // Ensure page reloads cleanly if already on the home page
      if (typeof window !== "undefined" && window.location.pathname === "/") {
        window.location.reload();
      }
    } catch (err) {
      console.error("Sign out error:", err);
      // Hard fallback if client-side signOut fails
      window.location.href = "/api/auth/signout";
    } finally {
      setIsSigningOut(false);
    }
  };

  const displayName = user.name || user.email?.split("@")[0] || "User";
  const initials = (displayName[0] || "U").toUpperCase();

  return (
    <div className="relative" ref={menuRef}>
      {/* User profile button */}
      <button
        type="button"
        id="user-profile-button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="true"
        aria-label={`${displayName}, account menu`}
        className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-mh-field bg-white py-1 pl-1.5 pr-3 transition-colors hover:bg-mh-soft focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-mh-ink"
      >
        {/* Avatar image or initial badge */}
        {user.image ? (
          <Image
            src={user.image}
            alt=""
            width={32}
            height={32}
            className="h-8 w-8 rounded-full object-cover"
            unoptimized
          />
        ) : (
          <div
            aria-hidden="true"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-mh-ink text-sm font-bold text-white"
          >
            {initials}
          </div>
        )}

        <span className="hidden max-w-[150px] truncate text-sm font-semibold text-mh-ink sm:block">
          {displayName}
        </span>

        <ChevronDown
          aria-hidden="true"
          className={`h-4 w-4 text-mh-muted transition-transform duration-200 ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div
          id="user-dropdown-menu"
          onMouseDown={(e) => e.stopPropagation()}
          className="absolute right-0 z-50 mt-2 w-64 max-w-[calc(100vw-2rem)] origin-top-right rounded-[18px] border border-mh-line-soft bg-white p-2 shadow-mh-lift"
        >
          {/* User profile summary */}
          <div className="mb-1 border-b border-mh-line-soft px-3 py-2.5">
            <div className="flex items-center gap-2.5">
              {user.image ? (
                <Image
                  src={user.image}
                  alt=""
                  width={40}
                  height={40}
                  className="h-10 w-10 rounded-full object-cover"
                  unoptimized
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-mh-ink text-sm font-bold text-white"
                >
                  {initials}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold leading-tight text-mh-ink">
                  {displayName}
                </p>
                {user.email && (
                  <p className="mt-0.5 truncate text-xs text-mh-muted">
                    {user.email}
                  </p>
                )}
              </div>
            </div>

            <div className="mt-2.5 flex w-fit items-center gap-1.5 rounded-full bg-mh-soft px-2.5 py-1 text-xs font-semibold text-mh-ink">
              <ShieldCheck
                className="h-3.5 w-3.5 text-mh-accent"
                aria-hidden="true"
              />
              <span>Google account connected</span>
            </div>
          </div>

          {/* Menu items */}
          <div className="space-y-0.5">
            <div className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-mh-muted">
              Account
            </div>

            <button
              type="button"
              id="sign-out-button"
              disabled={isSigningOut}
              onClick={handleSignOut}
              className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 text-sm font-semibold text-mh-danger transition-colors hover:bg-mh-danger-tint disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-mh-ink"
            >
              <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{isSigningOut ? "Signing out…" : "Sign out"}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
