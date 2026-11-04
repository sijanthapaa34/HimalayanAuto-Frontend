import { db } from "@/lib/db";

/**
 * Atomically generate the next sequential document number, e.g. INV-00042.
 * Uses a Counter table row per prefix to avoid duplicates.
 */
export async function nextNumber(prefix: string, width = 4): Promise<string> {
  const key = `seq:${prefix}`;
  const c = await db.counter.upsert({
    where: { key },
    update: { value: { increment: 1 } },
    create: { key, value: 1 },
  });
  return `${prefix}-${String(c.value).padStart(width, "0")}`;
}

/** Create a notification for specific roles. */
export async function notify(params: {
  type: string;
  title: string;
  message: string;
  roles?: string[]; // default ADMIN
  refType?: string;
  refId?: string;
}) {
  await db.notification.create({
    data: {
      type: params.type,
      title: params.title,
      message: params.message,
      roles: (params.roles ?? ["ADMIN"]).join(","),
      refType: params.refType,
      refId: params.refId,
    },
  });
}

/** Get a setting value with fallback default. */
export async function getSetting(key: string, fallback: string): Promise<string> {
  const s = await db.setting.findUnique({ where: { key } });
  return s?.value ?? fallback;
}

export async function getSettings(): Promise<Record<string, string>> {
  const rows = await db.setting.findMany();
  const map: Record<string, string> = {};
  for (const r of rows) map[r.key] = r.value;
  return map;
}

/** Create an inventory movement row and apply stock delta in one place. */
export async function recordMovement(params: {
  productId?: string | null;
  quantity: number; // positive or negative
  type: string;
  reference?: string | null;
  reason?: string | null;
  userId?: string | null;
  userName?: string | null;
  applyStock?: boolean; // default true: update product.stock
}) {
  const { productId, quantity, type, reference, reason, userId, userName } = params;
  const applyStock = params.applyStock !== false;
  await db.inventoryMovement.create({
    data: {
      productId: productId ?? null,
      quantity,
      type,
      reference: reference ?? null,
      reason: reason ?? null,
      userId: userId ?? null,
      userName: userName ?? null,
    },
  });
  if (applyStock && productId) {
    await db.product.update({
      where: { id: productId },
      data: { stock: { increment: quantity } },
    });
  }
}
