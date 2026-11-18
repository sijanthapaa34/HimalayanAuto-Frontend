"use client";

import { useEffect } from "react";
import { useAuth } from "@/lib/store";
import { ApiError } from "@/lib/api";
import { authApi } from "@/lib/api/auth";
import { normalizeAuthUser } from "@/lib/roles";
import { LoginView } from "@/components/layout/login-view";
import { AppShell } from "@/components/layout/app-shell";
import { toast } from "sonner";

export default function Home() {
  const user = useAuth((s) => s.user);
  const userId = user?.id;

  // Revalidate the persisted session against the server on load
  useEffect(() => {
    if (!userId) return;
    authApi
      .currentUser()
      .then((apiUser) => {
        if (useAuth.getState().user?.id === userId) {
          useAuth.getState().setUser(normalizeAuthUser(apiUser));
        }
      })
      .catch((err: unknown) => {
        if (useAuth.getState().user?.id === userId) {
          toast.error(
            err instanceof ApiError
              ? err.message
              : "Could not verify your session with the backend."
          );
        }
      });
  }, [userId]);

  if (!user) {
    return <LoginView />;
  }
  return <AppShell />;
}
