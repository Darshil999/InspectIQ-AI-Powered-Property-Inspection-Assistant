import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "InspectIQ | Property inspections, clearly documented",
  description: "An evidence-led workspace for move-in and move-out property inspections.",
  icons: { icon: "/icon.svg" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body>{children}</body>
    </html>
  );
}
