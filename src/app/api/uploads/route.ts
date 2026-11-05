import { NextRequest, NextResponse } from "next/server";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import crypto from "crypto";
import { requireAuth, isErr, badRequest, serverError } from "@/lib/server/auth";

// POST /api/uploads — upload an image (any authenticated staff).
// multipart/form-data with one or more `file` fields.
// Files are stored under public/uploads and served at /uploads/<name>.
const ALLOWED = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB per image

const EXT_BY_TYPE: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if (isErr(auth)) return auth.error;
  try {
    const form = await req.formData().catch(() => null);
    if (!form) return badRequest("Expected multipart/form-data with a file field");

    const files = form.getAll("file").filter((f): f is File => f instanceof File);
    if (files.length === 0) return badRequest("No file provided");

    const dir = path.join(process.cwd(), "public", "uploads");
    await mkdir(dir, { recursive: true });

    const urls: string[] = [];
    for (const file of files) {
      if (!ALLOWED.has(file.type)) {
        return badRequest(`Unsupported file type: ${file.type || "unknown"}. Use JPG, PNG, WEBP or GIF.`);
      }
      if (file.size > MAX_BYTES) {
        return badRequest(`${file.name || "Image"} is larger than 5 MB`);
      }
      const ext = EXT_BY_TYPE[file.type] ?? "jpg";
      const name = `${Date.now()}-${crypto.randomBytes(5).toString("hex")}.${ext}`;
      const buf = Buffer.from(await file.arrayBuffer());
      await writeFile(path.join(dir, name), buf);
      urls.push(`/uploads/${name}`);
    }

    return NextResponse.json({ urls, url: urls[0] });
  } catch (e) {
    return serverError(e);
  }
}
