
const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8080"
).replace(/\/+$/, "");

export function resolveImageUrl(url?: string | null): string {
  if (!url) return "";

  // Already an absolute URL or a browser-generated preview.
  if (
    url.startsWith("http://") ||
    url.startsWith("https://") ||
    url.startsWith("blob:") ||
    url.startsWith("data:")
  ) {
    return url;
  }

  // Backend-hosted files, e.g. /uploads/image.jpg
  return `${API_BASE_URL}${url.startsWith("/") ? url : `/${url}`}`;
}
