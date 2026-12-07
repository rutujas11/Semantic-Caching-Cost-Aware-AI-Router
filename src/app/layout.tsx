import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

export const metadata: Metadata = {
  title: "CacheWise AI · Intelligence, without the unnecessary compute",
  description:
    "Semantic caching and cost-aware model routing with real open-source models running in your browser via Transformers.js.",
};

export const viewport: Viewport = {
  themeColor: "#06080d",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`dark ${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="min-h-screen font-sans">
        <TooltipProvider delayDuration={150}>
          {children}
          <Toaster
            position="bottom-right"
            theme="dark"
            toastOptions={{
              className: "!bg-popover !border-white/10 !text-foreground !font-sans",
            }}
          />
        </TooltipProvider>
      </body>
    </html>
  );
}
