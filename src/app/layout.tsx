import type { Metadata } from "next";
import { Space_Grotesk, JetBrains_Mono, Noto_Sans_TC } from "next/font/google";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-mono-code",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

// Traditional Chinese UI text; self-hosted by next/font (no render-blocking stylesheet).
// Not preloaded: the CJK font is large and only needed once the 繁中 locale renders.
const notoSansTc = Noto_Sans_TC({
  variable: "--font-tc",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  preload: false,
});

export const metadata: Metadata = {
  title: "BoxSuite — 3D Box Optimizer & Packaging Waste Studio",
  description:
    "Stop paying to ship air. Compare 3D box packing, find the right box sizes from real orders, get ready for the EU PPWR 50% empty-space cap (enforced from 2030), and download 1:1 factory DXF box cut files.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${spaceGrotesk.variable} ${jetbrainsMono.variable} ${notoSansTc.variable}`}
    >
      <body className="min-h-[100dvh] bg-mist text-ink antialiased">
        {children}
      </body>
    </html>
  );
}
