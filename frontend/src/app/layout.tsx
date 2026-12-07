import type { Metadata } from "next";
import { DM_Sans, Geist, Geist_Mono, Outfit } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/components/auth/AuthProvider";

const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "MakeMeHire — Free Live Resume Builder & PDF Generator",
  description:
    "Build, customize, and export professional, ATS-friendly resumes in real-time. Features live responsive preview, drag-and-drop section reordering, Letter & A4 pagination, and instant PDF export.",
  keywords: [
    "resume builder",
    "free resume maker",
    "live resume editor",
    "ATS resume builder",
    "CV maker",
    "PDF resume generator",
    "professional resume templates",
  ],
  authors: [{ name: "MakeMeHire" }],
  creator: "MakeMeHire",
  openGraph: {
    title: "MakeMeHire — Free Live Resume Builder & PDF Generator",
    description:
      "Create professional, ATS-compliant resumes with real-time multi-device preview, customizable sections, and instant PDF export.",
    type: "website",
    siteName: "MakeMeHire",
  },
  twitter: {
    card: "summary_large_image",
    title: "MakeMeHire — Free Live Resume Builder & PDF Generator",
    description:
      "Create professional, ATS-compliant resumes with real-time multi-device preview and instant PDF export.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${dmSans.variable} ${outfit.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
