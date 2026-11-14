import { api } from "../api";
import { useAuth } from "../store";
import type { ApiAuthUser, AuthResponse } from "../types";

export const authApi = {
  login: (email: string, password: string) =>
    api.post<AuthResponse>("/api/auth/login", { email, password }),

  currentUser: () => api.get<ApiAuthUser>("/api/auth/me"),

  async logout() {
    try {
      if (useAuth.getState().accessToken) {
        await api.post<void>("/api/auth/logout");
      }
    } finally {
      useAuth.getState().logout();
    }
  },
};
