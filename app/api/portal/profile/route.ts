import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { normalizePhone } from "@/lib/format";
import { customerProfileSchema } from "@/lib/validators/schemas";
import { writeAuditLog } from "@/lib/audit";

export async function GET() {
  const auth = await requireApiAuth("customer_portal:read");
  if (!auth.ok) return auth.response;

  if (!auth.user.customerId) {
    return NextResponse.json({ error: "Profil tidak ditemukan." }, { status: 404 });
  }

  const customer = await prisma.customer.findUnique({
    where: { id: auth.user.customerId },
    select: {
      id: true,
      code: true,
      fullName: true,
      phone: true,
      address: true,
    },
  });

  if (!customer) {
    return NextResponse.json({ error: "Profil tidak ditemukan." }, { status: 404 });
  }

  return NextResponse.json({
    profile: {
      ...customer,
      username: auth.user.username,
    },
  });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireApiAuth("customer_portal:read");
  if (!auth.ok) return auth.response;

  if (!auth.user.customerId) {
    return NextResponse.json({ error: "Profil tidak ditemukan." }, { status: 404 });
  }

  const body: unknown = await req.json();
  const parsed = customerProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data profil tidak valid." },
      { status: 400 }
    );
  }

  const norm = normalizePhone(parsed.data.phone);
  if (norm.normalized.length < 10) {
    return NextResponse.json(
      { error: "Nomor WhatsApp tidak valid." },
      { status: 400 }
    );
  }

  const duplicate = await prisma.customer.findFirst({
    where: {
      phoneNormalized: norm.normalized,
      id: { not: auth.user.customerId },
    },
  });
  if (duplicate) {
    return NextResponse.json(
      { error: "Nomor WhatsApp sudah terdaftar oleh pelanggan lain." },
      { status: 409 }
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const cust = await tx.customer.update({
      where: { id: auth.user.customerId! },
      data: {
        fullName: parsed.data.fullName,
        phone: norm.display,
        phoneNormalized: norm.normalized,
        address: parsed.data.address?.trim() || null,
      },
      select: {
        id: true,
        code: true,
        fullName: true,
        phone: true,
        address: true,
      },
    });

    await tx.user.update({
      where: { id: auth.user.id },
      data: { fullName: parsed.data.fullName },
    });

    return cust;
  });

  await writeAuditLog({
    userId: auth.user.id,
    action: "CUSTOMER_PROFILE_UPDATED",
    entityType: "Customer",
    entityId: updated.id,
    summary: `Pelanggan ${updated.fullName} memperbarui profil`,
  });

  return NextResponse.json({
    profile: {
      ...updated,
      username: auth.user.username,
    },
  });
}
