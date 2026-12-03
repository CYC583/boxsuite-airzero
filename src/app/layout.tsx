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
  metadataBase: new URL("https://boxsuite-airzero.vercel.app"),
  title: "BoxSuite — 3D Box Optimizer & Packaging Waste Studio",
  description:
    "Cut cardboard and plastic void fill: pick right-sized box sets from your real orders, measured against the EU PPWR 50% empty-space cap (applies from 2030 at the earliest), with 1:1 factory DXF cut files.",
  openGraph: {
    title: "BoxSuite — right-size your boxes, stop filling them with plastic",
    description:
      "Simulated on 10,000 real orders, vs. 4 stock box sizes packed the same way: US mode −13.5% packaging mass, EU mode −44% plastic void fill. Free, in the browser.",
    url: "/",
    siteName: "BoxSuite",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "BoxSuite — right-size your boxes, stop filling them with plastic",
    description:
      "Simulated on 10,000 real orders, vs. 4 stock box sizes packed the same way: US mode −13.5% packaging mass, EU mode −44% plastic void fill.",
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
      className={`${spaceGrotesk.variable} ${jetbrainsMono.variable} ${notoSansTc.variable}`}
    >
      <body className="min-h-[100dvh] bg-mist text-ink antialiased">
        {children}
      </body>
    </html>
  );
}
