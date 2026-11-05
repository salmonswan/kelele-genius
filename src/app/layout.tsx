import type { Metadata } from "next";
import localFont from "next/font/local";
import { Providers } from "@/components/providers";
import "./globals.css";

// The fonts live in ./fonts rather than being fetched from Google at build
// time: a production build failed on 2026-11-05 when that fetch did. Latin
// subset only, taken from Google Fonts (SIL Open Font License).
const spaceGrotesk = localFont({
  src: "./fonts/space-grotesk.woff2",
  variable: "--font-headline",
  weight: "400 700",
  display: "swap",
});

// The sign-in screens' headlines (Figma "Landing & Login Pages", 2026-11).
const display = localFont({
  src: "./fonts/special-gothic-expanded-one.woff2",
  variable: "--font-gothic",
  weight: "400",
  display: "swap",
});

const dmSans = localFont({
  src: "./fonts/dm-sans.woff2",
  variable: "--font-body",
  weight: "400 700",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Genius",
  description: "Uganda's vetted creative gallery.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${spaceGrotesk.variable} ${dmSans.variable} ${display.variable} h-full`}
    >
      <body className="min-h-full flex flex-col">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
