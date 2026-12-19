import type { ReactNode } from "react";

export const metadata = {
  title: "REM · RiverGate",
  icons: { icon: "/rem/mark.svg", apple: "/rem/touch.png" },
  manifest: "/rem/rem.webmanifest",
  appleWebApp: { capable: true, title: "REM", statusBarStyle: "default" },
};

export const viewport = { themeColor: "#0c343d", viewportFit: "cover" };

export default function TeamLayout({ children }: { children: ReactNode }) {
  return children;
}
