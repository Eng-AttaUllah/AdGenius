import type { Metadata } from "next";
import type { ReactNode } from "react";

import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "AdGenius AI | Turn Any Business Into a Stunning Advertisement With AI",
    template: "%s · AdGenius AI",
  },
  description:
    "Share your website or tell us about your business. AdGenius plans your ads, writes the copy and builds finished designs you can edit, download and publish.",
  applicationName: "AdGenius AI",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-white font-sans text-slate-900">{children}</body>
    </html>
  );
}
