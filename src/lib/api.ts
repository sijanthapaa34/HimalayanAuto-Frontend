"use client";

// Client-side API helper. Adds auth headers (JWT Bearer token with
// x-user-id fallback), transparently refreshes expired access tokens
// and unwraps errors.

import { useAuth } from "./store";

const API_BASE_URL = "http://localhost:8080";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const AUTH_PATHS = ["/api/auth/login", "/api/auth/refresh"];

function authHeaders(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const { accessToken, user } = useAuth.getState();
  if (accessToken) return { Authorization: `Bearer ${accessToken}` };
  if (user?.id) return { "x-user-id": user.id }; // legacy persisted sessions
  return {};
}

// ---------- Refresh token flow (single-flight) ----------
let refreshInFlight: Promise<boolean> | null = null;

function tryRefresh(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const { refreshToken, setTokens } = useAuth.getState();
        if (!refreshToken) return false;
        const res = await fetch(`${API_BASE_URL}/api/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refreshToken }),
          cache: "no-store",
        });
        if (!res.ok) return false;
        const json = (await res.json()) as {
          data?: { accessToken?: string; refreshToken?: string };
        };
        const next = json?.data;
        if (!next?.accessToken || !next.refreshToken) return false;
        setTokens({ accessToken: next.accessToken, refreshToken: next.refreshToken });
        return true;
      } catch {
        return false;
      } finally {
        // Release the single-flight slot on the next microtask tick
        setTimeout(() => {
          refreshInFlight = null;
        }, 0);
      }
    })();
  }
  return refreshInFlight;
}

async function execute<T>(method: string, path: string, body?: unknown): Promise<T> {
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: {
      ...(isForm ? {} : { "Content-Type": "application/json" }),
      ...authHeaders(),
    },
    body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
    cache: "no-store",
  });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const message =
      (data && typeof data === "object" && "error" in data && typeof (data as { error: unknown }).error === "string"
        ? (data as { error: string }).error
        : null) ??
      (data && typeof data === "object" && "message" in data && typeof (data as { message: unknown }).message === "string"
        ? (data as { message: string }).message
        : null) ??
      `Request failed (${res.status})`;
    throw new ApiError(message, res.status);
  }
  return data as T;
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const isAuthPath = AUTH_PATHS.some((p) => path.startsWith(p));
  try {
    return await execute<T>(method, path, body);
  } catch (err) {
    // Access token expired → exchange refresh token once, then retry.
    if (
      err instanceof ApiError &&
      err.status === 401 &&
      !isAuthPath &&
      typeof window !== "undefined"
    ) {
      const refreshed = await tryRefresh();
      if (refreshed) {
        return execute<T>(method, path, body);
      }
      // Session cannot be recovered → drop it so the login screen shows.
      useAuth.getState().logout();
    }
    throw err;
  }
}

export const api = {
  get: <T>(path: string) => request<T>("GET", path),
  post: <T>(path: string, body?: unknown) => request<T>("POST", path, body),
  patch: <T>(path: string, body?: unknown) => request<T>("PATCH", path, body),
  put: <T>(path: string, body?: unknown) => request<T>("PUT", path, body),
  del: <T>(path: string) => request<T>("DELETE", path),
};

/** Build a query string from an object, skipping empty values */
export function qs(params: Record<string, string | number | undefined | null>): string {
  const entries = Object.entries(params).filter(
    ([, v]) => v !== undefined && v !== null && v !== ""
  );
  if (entries.length === 0) return "";
  return "?" + entries.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join("&");
}
