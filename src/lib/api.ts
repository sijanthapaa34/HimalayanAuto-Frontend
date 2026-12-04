"use client";

// Client-side API helper for the Spring Boot REST API.

import { useAuth } from "./store";

export const API_BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8080").replace(/\/+$/, "");

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

type ApiEnvelope<T> = {
  success?: boolean;
  data?: T;
  error?: {
    code?: string;
    message?: string;
    details?: string;
  };
};

const AUTH_PATHS = ["/api/auth/login", "/api/auth/refresh", "/api/auth/logout"];

function authHeaders(): HeadersInit {
  if (typeof window === "undefined") return {};
  const { accessToken } = useAuth.getState();
  if (accessToken) return { Authorization: `Bearer ${accessToken}` };
  return {};
}

type RefreshResult = "refreshed" | "invalid";
let refreshInFlight: Promise<RefreshResult> | null = null;

function accessTokenExpiresSoon(): boolean {
  const { accessToken } = useAuth.getState();
  const payload = accessToken?.split(".")[1];
  if (!payload) return false;

  try {
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const claims = JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="))) as {
      exp?: unknown;
    };
    return typeof claims.exp === "number" && claims.exp * 1000 <= Date.now() + 30_000;
  } catch {
    return false;
  }
}

function errorFromPayload(payload: unknown, status: number): ApiError {
  const envelope = payload && typeof payload === "object" ? (payload as ApiEnvelope<unknown>) : undefined;
  const backendError = envelope?.error;
  const statusMessage =
    status === 401
      ? "Your session is invalid or expired. Please sign in again."
      : status === 403
        ? "You do not have permission to perform this action."
        : status === 404
          ? "The requested API resource was not found."
          : status >= 500
            ? "The backend server encountered an error. Please try again later."
            : null;
  const message =
    statusMessage ??
    backendError?.message ??
    (payload && typeof payload === "object" && "message" in payload && typeof payload.message === "string"
      ? payload.message
      : null) ??
    `Request failed (${status})`;
  return new ApiError(message, status, backendError?.code);
}

async function readPayload(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    if (res.ok) {
      throw new ApiError("The backend returned an invalid response.", 502);
    }
    return { message: text };
  }
}

async function fetchBackend(input: RequestInfo | URL, init: RequestInit): Promise<Response> {
  try {
    return await fetch(input, init);
  } catch {
    throw new ApiError("Unable to reach the backend API.", 0);
  }
}

function unwrap<T>(payload: unknown, status: number): T {
  if (payload && typeof payload === "object" && "success" in payload) {
    const envelope = payload as ApiEnvelope<T>;
    if (envelope.success === false) {
      throw errorFromPayload(payload, status);
    }
    if (envelope.success === true) return envelope.data as T;
  }
  return payload as T;
}

async function refreshAccessToken(): Promise<RefreshResult> {
  const { refreshToken, setTokens } = useAuth.getState();
  if (!refreshToken) return "invalid";

  const res = await fetchBackend(`${API_BASE_URL}/api/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken }),
    cache: "no-store",
    credentials: "include",
  });
  const payload = await readPayload(res);

  if (res.status === 401 || res.status === 403) return "invalid";
  if (!res.ok) throw errorFromPayload(payload, res.status);

  const data = unwrap<{
    accessToken?: string;
    refreshToken?: string;
  }>(payload, res.status);
  if (!data?.accessToken || !data.refreshToken) {
    throw new ApiError("The backend returned an invalid refresh response.", 502);
  }
  setTokens({ accessToken: data.accessToken, refreshToken: data.refreshToken });
  return "refreshed";
}

function tryRefresh(): Promise<RefreshResult> {
  if (!refreshInFlight) {
    refreshInFlight = refreshAccessToken().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

async function execute<T>(method: string, path: string, body?: unknown): Promise<T> {
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  const res = await fetchBackend(`${API_BASE_URL}${path}`, {
    method,
    headers: {
      ...(isForm ? {} : { "Content-Type": "application/json" }),
      ...authHeaders(),
    },
    body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
    cache: "no-store",
    credentials: "include",
  });
  const payload = await readPayload(res);
  if (!res.ok) throw errorFromPayload(payload, res.status);
  return unwrap<T>(payload, res.status);
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const isAuthPath = AUTH_PATHS.some((p) => path.startsWith(p));
  if (
    !isAuthPath &&
    typeof window !== "undefined" &&
    accessTokenExpiresSoon()
  ) {
    const refreshResult = await tryRefresh();
    if (refreshResult === "invalid") {
      useAuth.getState().logout();
      throw new ApiError("Your session is invalid or expired. Please sign in again.", 401);
    }
  }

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
      const refreshResult = await tryRefresh();
      if (refreshResult === "refreshed") {
        return execute<T>(method, path, body);
      }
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
