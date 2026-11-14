"use client";

import { useEffect } from "react";
import { useAuth, useNav } from "@/lib/store";
import { canAccessView } from "@/lib/permissions";
import { api } from "@/lib/api";
import { LoginView } from "@/components/layout/login-view";
import { AppShell } from "@/components/layout/app-shell";

export default function Home() {
  const user = useAuth((s) => s.user);
  const { view, goHome } = useNav();

  // Revalidate the persisted session against the server on load
  useEffect(() => {
    if (!user) return;
    api
      .get("/api/settings")
      .catch(() => {
        useAuth.getState().logout();
      });
  }, [user]);

  // Guard unauthorized views after role change / stale state
  useEffect(() => {
    if (user && !canAccessView(user, view)) {
      goHome();
    }
  }, [user, view, goHome]);

  if (!user) {
    return <LoginView />;
  }
  return <AppShell />;
}
