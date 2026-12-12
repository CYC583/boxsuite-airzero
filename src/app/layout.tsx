import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

// Fonts are bundled in src/fonts (latin subset, variable weight 400–700, SIL OFL 1.1) so the
// build never has to download them from Google Fonts — a transient fetch error used to fail it.
const spaceGrotesk = localFont({
  src: "../fonts/SpaceGrotesk-latin-wght.woff2",
  variable: "--font-display",
  weight: "400 700",
  display: "swap",
});

const jetbrainsMono = localFont({
  src: "../fonts/JetBrainsMono-latin-wght.woff2",
  variable: "--font-mono-code",
  weight: "400 700",
  display: "swap",
});

// Not preloaded: only needed once the 繁中 locale renders. CJK glyphs fall back to the
// system font (PingFang TC etc.), as before.
const notoSansTc = localFont({
  src: "../fonts/NotoSansTC-latin-wght.woff2",
  variable: "--font-tc",
  weight: "400 700",
  display: "swap",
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
      "Simulated on real orders. Per shop, on later orders, the median shop uses 11–17% less packaging than with 6 stock box sizes packed the same way; on 10,000 pooled orders, 13.5% less than with 4. Orders within the EU's 50% empty-space cap 7% → 25–27%. Free, in the browser.",
    url: "/",
    siteName: "BoxSuite",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "BoxSuite — right-size your boxes, stop filling them with plastic",
    description:
      "Simulated on real orders. Per shop, on later orders, the median shop uses 11–17% less packaging than with 6 stock box sizes packed the same way; on 10,000 pooled orders, 13.5% less than with 4. Orders within the EU's 50% empty-space cap 7% → 25–27%.",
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
