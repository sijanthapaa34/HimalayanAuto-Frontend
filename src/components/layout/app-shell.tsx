"use client";

import { useState } from "react";
import { Sidebar } from "./sidebar";
import { Header } from "./header";
import { ViewRenderer } from "@/components/views";
import { useNav } from "@/lib/store";
import { canAccessView } from "@/lib/permissions";
import { useAuth } from "@/lib/store";

export function AppShell() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const user = useAuth((s) => s.user);
  const { view, goHome } = useNav();

  if (!user) return null;

  // Guard: if the current view is not allowed for this role, go home
  if (!canAccessView(user, view)) {
    setTimeout(goHome, 0);
  }

  return (
    <div className="min-h-screen flex bg-background">
      <Sidebar
        collapsed={collapsed}
        onToggle={() => setCollapsed((v) => !v)}
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
      />
      <div className="flex-1 flex flex-col min-w-0">
        <Header onMobileMenu={() => setMobileOpen(true)} />
        <main className="flex-1 p-4 md:p-5">
          <ViewRenderer />
        </main>
        <footer className="mt-auto border-t bg-white px-4 py-2.5 flex flex-col sm:flex-row items-center justify-between gap-1 text-[11px] text-muted-foreground no-print">
          <span>© {new Date().getFullYear()} CF Motor — Buddha Chowk, Pokhara, Nepal</span>
          <span>Internal Management System · Staff use only</span>
        </footer>
      </div>
    </div>
  );
}
