import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { getSystemSettings } from "@/lib/db/helpers";
import { settingsSchema } from "@/lib/validators/schemas";
import { writeAuditLog } from "@/lib/audit";

export async function GET() {
  const auth = await requireApiAuth("settings:manage");
  if (!auth.ok) return auth.response;

  const settings = await getSystemSettings();
  return NextResponse.json({ settings });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireApiAuth("settings:manage");
  if (!auth.ok) return auth.response;

  const body: unknown = await req.json();
  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Pengaturan tidak valid." },
      { status: 400 }
    );
  }

  const updated = await prisma.setting.upsert({
    where: { id: "default" },
    update: parsed.data,
    create: { id: "default", ...parsed.data },
  });

  await writeAuditLog({
    userId: auth.user.id,
    action: "SETTINGS_UPDATED",
    entityType: "Setting",
    entityId: "default",
    summary: `Memperbarui tarif & pengaturan operasional (Reguler Rp${updated.regularRate}, Happy Hour Rp${updated.happyHourRate})`,
  });

  return NextResponse.json({ settings: updated });
}
