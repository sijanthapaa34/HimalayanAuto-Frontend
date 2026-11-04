"use client";

import { useState, useRef, useEffect, useLayoutEffect } from "react";
import { Sidebar } from "./sidebar";
import { Header } from "./header";
import { ViewRenderer } from "@/components/views";
import { useNav } from "@/lib/store";
import { canAccessView } from "@/lib/permissions";
import { useAuth } from "@/lib/store";

/* Layout effect that is safe during SSR (AppShell renders on the server too) */
const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

export function AppShell() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const user = useAuth((s) => s.user);
  const { view, params, goHome } = useNav();
  const scrollRef = useRef<HTMLElement>(null);

  /*
   * The window never scrolls (html/body are overflow-hidden). Content scrolls
   * inside <main>, which is a sibling of the header — so the header can never
   * be affected by scrollbars. On navigation, reset the content scroll here.
   */
  useIsomorphicLayoutEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [view, params]);

  if (!user) return null;

  // Guard: if the current view is not allowed for this role, go home
  if (!canAccessView(user, view)) {
    setTimeout(goHome, 0);
  }

  return (
    <div className="h-dvh overflow-hidden flex bg-background">
      <Sidebar
        collapsed={collapsed}
        onToggle={() => setCollapsed((v) => !v)}
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
      />
      <div className="flex-1 flex flex-col min-w-0">
        <Header onMobileMenu={() => setMobileOpen(true)} />
        <main
          ref={scrollRef}
          className="flex-1 min-h-0 overflow-y-scroll overscroll-contain [scrollbar-gutter:stable] p-4 md:p-5"
        >
          <ViewRenderer />
        </main>
        <footer className="shrink-0 border-t bg-white px-4 py-2.5 flex flex-col sm:flex-row items-center justify-between gap-1 text-[11px] text-muted-foreground no-print">
          <span>© {new Date().getFullYear()} CF Motor — Buddha Chowk, Pokhara, Nepal</span>
          <span>Internal Management System · Staff use only</span>
        </footer>
      </div>
    </div>
  );
}
