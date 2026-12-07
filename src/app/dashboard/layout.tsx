"use client";

import { useEffect, useState } from "react";
import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";
import { MobileNav } from "@/components/layout/mobile-nav";
import { ErrorBoundary } from "@/components/common/error-boundary";
import { useAppStore } from "@/store/app-store";

const COLLAPSE_KEY = "cachewise:sidebar-collapsed";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const init = useAppStore((s) => s.init);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    void init();
    setCollapsed(localStorage.getItem(COLLAPSE_KEY) === "1");
  }, [init]);

  const toggle = () =>
    setCollapsed((c) => {
      localStorage.setItem(COLLAPSE_KEY, c ? "0" : "1");
      return !c;
    });

  return (
    <div className="relative flex h-screen overflow-hidden">
      <div className="pointer-events-none fixed inset-0 -z-10">
        <div className="bg-grid mask-fade-b absolute inset-x-0 top-0 h-[520px] opacity-60" />
        <div className="absolute -top-40 left-1/3 h-[420px] w-[620px] rounded-full bg-primary/[0.07] blur-[120px]" />
        <div className="absolute -top-20 right-0 h-[320px] w-[420px] rounded-full bg-sky/[0.05] blur-[120px]" />
      </div>
      <Sidebar collapsed={collapsed} onToggle={toggle} />
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Topbar />
        <main className="scrollbar-thin flex-1 overflow-y-auto px-4 pb-24 pt-6 md:px-8 md:pb-10">
          <div className="mx-auto w-full max-w-[1400px]">
            <ErrorBoundary label="This page">{children}</ErrorBoundary>
          </div>
        </main>
        <MobileNav />
      </div>
    </div>
  );
}
