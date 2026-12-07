"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signIn } from "next-auth/react";
import { FilePlus2, FileText } from "lucide-react";

import { UserMenu } from "@/components/auth/UserMenu";
import { GoogleLogo } from "@/components/ui/GoogleLogo";
import {
  mhPrimaryButtonClass,
  mhSecondaryButtonClass,
} from "@/components/ui/themeClasses";

interface LandingHeaderProps {
  isLoading: boolean;
  user: { name?: string | null; email?: string | null; image?: string | null } | null;
  onClickNewResume?: () => void;
  signInCallbackUrl?: string;
}

const NAV_LINK_CLASS =
  "inline-flex min-h-11 items-center rounded-full px-1 text-[15px] font-semibold whitespace-nowrap text-mh-muted transition-colors hover:text-mh-ink";
const NAV_LINK_ACTIVE_CLASS =
  "inline-flex min-h-11 items-center rounded-full px-1 text-[15px] font-bold whitespace-nowrap text-mh-ink underline decoration-mh-accent decoration-2 underline-offset-8";

const NAV_ITEM_LIST = [
  { href: "/", label: "My resumes" },
  { href: "/ats-score", label: "ATS Checker" },
  { href: "/tailor", label: "Tailor Resume" },
];

export function LandingHeader({
  isLoading,
  user,
  onClickNewResume,
  signInCallbackUrl = "/",
}: LandingHeaderProps) {
  const pathname = usePathname();
  const onClickSignIn = () => signIn("google", { callbackUrl: signInCallbackUrl });

  return (
    <header className="relative z-40">
      <div className="mx-auto mt-4 flex w-[calc(100%-1.5rem)] max-w-[1200px] flex-wrap items-center gap-x-5 gap-y-1 rounded-[28px] bg-white py-2.5 pr-3 pl-4 shadow-mh-card sm:w-[calc(100%-2rem)] sm:rounded-full sm:pr-3.5 sm:pl-5">
        <Link
          href="/"
          aria-label="MakeMeHire home"
          className="mr-auto flex items-center gap-2.5"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-mh-accent text-white">
            <FileText className="h-[22px] w-[22px]" aria-hidden="true" />
          </span>
          <span className="font-display text-[21px] font-bold tracking-tight text-mh-ink">
            MakeMeHire
          </span>
        </Link>

        <nav
          aria-label="Main"
          className="order-3 flex basis-full items-center gap-5 sm:order-none sm:basis-auto sm:gap-6"
        >
          {NAV_ITEM_LIST.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={isActive ? NAV_LINK_ACTIVE_CLASS : NAV_LINK_CLASS}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {isLoading ? (
          <div
            className="h-11 w-28 animate-pulse rounded-full bg-mh-line"
            role="status"
            aria-label="Loading account"
          />
        ) : user ? (
          <div className="flex items-center gap-2 sm:gap-3">
            <UserMenu user={user} />
            {onClickNewResume && (
              <button
                type="button"
                onClick={onClickNewResume}
                className={`${mhPrimaryButtonClass} max-sm:hidden`}
              >
                <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                <span>New resume</span>
              </button>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={onClickSignIn}
            className={mhSecondaryButtonClass}
          >
            <GoogleLogo className="h-4 w-4 shrink-0" />
            <span>
              Sign in<span className="hidden sm:inline"> with Google</span>
            </span>
          </button>
        )}
      </div>
    </header>
  );
}
