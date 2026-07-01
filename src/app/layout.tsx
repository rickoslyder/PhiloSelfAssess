import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PhiloSelfAssess — a worldview mirror",
  description: "A reflective map of your philosophical worldview. A mirror, not a diagnosis.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body><main>{children}</main></body>
    </html>
  );
}
