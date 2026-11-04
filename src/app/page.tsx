"use client";

import { useEffect } from "react";
import { useAuth, useNav } from "@/lib/store";
import { canAccessView } from "@/lib/permissions";
import { LoginView } from "@/components/layout/login-view";
import { AppShell } from "@/components/layout/app-shell";

export default function Home() {
  const user = useAuth((s) => s.user);
  const { view, goHome } = useNav();

  // Revalidate the persisted session against the server on load
  useEffect(() => {
    if (!user) return;
    fetch("/api/settings", { headers: { "x-user-id": user.id } })
      .then((res) => {
        if (!res.ok) throw new Error("session invalid");
      })
      .catch(() => {
        useAuth.getState().setUser(null);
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
