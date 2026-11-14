/**
 * One-off: align the admin account with the HimalayanAuto auth contract.
 *   email:    admin@himalayanauto.com
 *   fullName: Mahesh Shrestha
 *   password: Mahesh12345678  (stored as sha256("cfmotor:<pw>"))
 */
import { createHash } from "crypto";
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

function hash(pw: string) {
  return createHash("sha256").update(`cfmotor:${pw}`).digest("hex");
}

async function main() {
  const admin = await db.user.findFirst({ where: { role: "ADMIN" }, orderBy: { createdAt: "asc" } });
  if (!admin) {
    console.error("No ADMIN user found");
    process.exit(1);
  }
  const updated = await db.user.update({
    where: { id: admin.id },
    data: {
      email: "admin@himalayanauto.com",
      name: "Mahesh Shrestha",
      password: hash("Mahesh12345678"),
    },
  });
  console.log(`Updated admin user: username=${updated.username} email=${updated.email} name=${updated.name}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
