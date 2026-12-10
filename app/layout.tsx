import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AutomationSEO — Audit, Fix & Optimize Your Website Automatically",
  description:
    "Scan your website, detect SEO issues, and fix them in bulk with one click. Connect WordPress, run a real audit, review suggested fixes and apply them — safely, with rollback. Free plan, no card, no trial.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-page text-ink antialiased">{children}</body>
    </html>
  );
}
