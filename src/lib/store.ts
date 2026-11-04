"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { AuthUser, NavState, ViewKey } from "./types";
import { canAccessView } from "./permissions";

interface AuthSlice {
  user: AuthUser | null;
  setUser: (u: AuthUser | null) => void;
  logout: () => void;
}

interface NavSlice {
  view: ViewKey;
  params: Record<string, string>;
  navigate: (view: ViewKey, params?: Record<string, string>) => void;
  /** Navigate back to the dashboard of the current role */
  goHome: () => void;
}

export const useAuth = create<AuthSlice>()(
  persist(
    (set) => ({
      user: null,
      setUser: (u) => set({ user: u }),
      logout: () => {
        set({ user: null });
        useNav.getState().goHome();
      },
    }),
    { name: "cfmotor-auth" }
  )
);

export const useNav = create<NavSlice>()((set, get) => ({
  view: "dashboard",
  params: {},
  navigate: (view, params = {}) => {
    const user = useAuth.getState().user;
    if (user && !canAccessView(user, view)) {
      // silently redirect to dashboard if unauthorized
      set({ view: "dashboard", params: {} });
      return;
    }
    set({ view, params });
    if (typeof window !== "undefined") window.scrollTo({ top: 0 });
  },
  goHome: () => set({ view: "dashboard", params: {} }),
}));

/** Convenience hook returning navigate with fallbacks */
export function useNavigate() {
  return useNav((s) => s.navigate);
}
