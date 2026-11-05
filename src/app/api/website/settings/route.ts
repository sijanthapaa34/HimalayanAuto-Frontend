import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth, isErr, badRequest, serverError } from "@/lib/server/auth";

/** Plain scalar shape so the same object can be used for both update & create. */
type SettingsPatch = {
  siteTitle?: string;
  tagline?: string;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  facebook?: string | null;
  instagram?: string | null;
  sitePublished?: boolean;
  updatedBy?: string;
};

/** Validate an optional text field. Returns the trimmed value or an error message. */
function checkText(
  value: unknown,
  label: string,
  max: number,
  required = false
): { value: string; error: null } | { value: null; error: string } {
  if (value === undefined || value === null) {
    return required ? { value: null, error: `${label} is required` } : { value: "", error: null };
  }
  if (typeof value !== "string") return { value: null, error: `${label} must be text` };
  const trimmed = value.trim();
  if (required && !trimmed) return { value: null, error: `${label} is required` };
  if (trimmed.length > max) return { value: null, error: `${label} must be at most ${max} characters` };
  return { value: trimmed, error: null };
}

// GET /api/website/settings — site settings (creates the default row if missing) (ADMIN, SERVICE)
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN", "SERVICE"]);
  if (isErr(auth)) return auth.error;
  try {
    const settings = await db.websiteSetting.upsert({
      where: { id: "main" },
      update: {},
      create: { id: "main" },
    });
    return NextResponse.json({ settings });
  } catch (e) {
    return serverError(e);
  }
}

// PATCH /api/website/settings — update site settings (ADMIN)
export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN"]);
  if (isErr(auth)) return auth.error;
  try {
    const body = await req.json();
    const data: SettingsPatch = {};

    if (body.siteTitle !== undefined) {
      const siteTitle = checkText(body.siteTitle, "Site title", 120, true);
      if (siteTitle.value === null) return badRequest(siteTitle.error);
      data.siteTitle = siteTitle.value;
    }
    if (body.tagline !== undefined) {
      const tagline = checkText(body.tagline, "Tagline", 120, true);
      if (tagline.value === null) return badRequest(tagline.error);
      data.tagline = tagline.value;
    }
    for (const field of ["phone", "email", "address", "facebook", "instagram"] as const) {
      if (body[field] !== undefined) {
        const v = checkText(body[field], field.charAt(0).toUpperCase() + field.slice(1), 240);
        if (v.value === null) return badRequest(v.error);
        data[field] = v.value || null;
      }
    }
    if (body.sitePublished !== undefined) {
      if (typeof body.sitePublished !== "boolean") {
        return badRequest("sitePublished must be true or false");
      }
      data.sitePublished = body.sitePublished;
    }
    data.updatedBy = auth.user.name;

    const settings = await db.websiteSetting.upsert({
      where: { id: "main" },
      update: data,
      create: { id: "main", ...data },
    });
    return NextResponse.json({ settings });
  } catch (e) {
    return serverError(e);
  }
}
