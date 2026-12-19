import type { Metadata } from "next";
import type { ReactNode } from "react";

import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "AdGenius AI — Turn Any Business Into a Stunning Advertisement With AI",
    template: "%s · AdGenius AI",
  },
  description:
    "AdGenius AI analyzes your website or business details, builds a marketing strategy, writes on-brand copy and designs ready-to-publish advertisements in minutes.",
  applicationName: "AdGenius AI",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-white font-sans text-slate-900">{children}</body>
    </html>
  );
}
