import type { Metadata, Viewport } from "next";
import { Caveat, Manrope } from "next/font/google";
import { QueryProvider } from "@/components/QueryProvider";
import "./globals.css";

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

const caveat = Caveat({
  variable: "--font-caveat",
  subsets: ["latin"],
  weight: ["600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Ka Book",
    template: "%s · Ka Book",
  },
  description:
    "Offline-first shop credit ledger and customer balance portal for Ghanaian shops.",
  applicationName: "Ka Book",
};

export const viewport: Viewport = {
  themeColor: "#1F6B4A",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${manrope.variable} ${caveat.variable} h-full scroll-smooth antialiased`}
    >
      <body className="min-h-full flex flex-col bg-canvas text-ink font-sans">
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  );
}
