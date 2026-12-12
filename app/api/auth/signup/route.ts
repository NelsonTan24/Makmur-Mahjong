import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import {
  checkIpRateLimit,
  createSession,
  hashPassword,
  recordIpFailure,
} from "@/lib/auth/session";
import { generateNextCode } from "@/lib/db/helpers";
import { normalizePhone } from "@/lib/format";
import { signupSchema } from "@/lib/validators/schemas";
import { writeAuditLog } from "@/lib/audit";

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for") ?? "local";
    const ipLimit = checkIpRateLimit(`signup:${ip}`);
    if (!ipLimit.allowed) {
      return NextResponse.json(
        {
          error: `Terlalu banyak percobaan pendaftaran. Coba lagi dalam ${ipLimit.retryMinutes ?? 15} menit.`,
        },
        { status: 429 }
      );
    }

    const body: unknown = await req.json();
    const parsed = signupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data pendaftaran tidak valid." },
        { status: 400 }
      );
    }

    const username = parsed.data.username.toLowerCase();
    const existingUsername = await prisma.user.findUnique({ where: { username } });
    if (existingUsername) {
      recordIpFailure(`signup:${ip}`);
      return NextResponse.json(
        { error: `Username "${username}" sudah digunakan. Silakan pilih username lain.` },
        { status: 409 }
      );
    }

    const norm = normalizePhone(parsed.data.phone);
    if (norm.normalized.length < 10) {
      return NextResponse.json(
        { error: "Nomor WhatsApp / HP tidak valid. Gunakan format 08xx atau +628xx." },
        { status: 400 }
      );
    }

    const existingCustomer = await prisma.customer.findUnique({
      where: { phoneNormalized: norm.normalized },
      include: { user: true },
    });

    if (existingCustomer?.user) {
      return NextResponse.json(
        {
          error:
            "Nomor WhatsApp ini sudah terdaftar pada akun pelanggan lain. Silakan masuk menggunakan akun Anda.",
        },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const userCode = await generateNextCode("user");
    const custCode = existingCustomer
      ? existingCustomer.code
      : await generateNextCode("customer");

    const now = new Date();
    const createdUser = await prisma.$transaction(async (tx) => {
      let customerId: string;

      if (existingCustomer) {
        const updatedCust = await tx.customer.update({
          where: { id: existingCustomer.id },
          data: {
            fullName: parsed.data.fullName,
            address: parsed.data.address?.trim() || existingCustomer.address,
            isDeleted: false,
          },
        });
        customerId = updatedCust.id;
      } else {
        const newCust = await tx.customer.create({
          data: {
            code: custCode,
            fullName: parsed.data.fullName,
            phone: norm.display,
            phoneNormalized: norm.normalized,
            address: parsed.data.address?.trim() || null,
          },
        });
        customerId = newCust.id;
      }

      return tx.user.create({
        data: {
          code: userCode,
          fullName: parsed.data.fullName,
          username,
          passwordHash,
          role: "CUSTOMER",
          customerId,
          isActive: true,
          mustChangePassword: false,
          lastLoginAt: now,
        },
      });
    });

    const isHttps =
      req.headers.get("x-forwarded-proto") === "https" ||
      req.nextUrl.protocol === "https:";
    await createSession(createdUser.id, isHttps);

    await writeAuditLog({
      userId: createdUser.id,
      action: "CUSTOMER_SIGNUP",
      entityType: "User",
      entityId: createdUser.id,
      summary: `Pelanggan baru mendaftar mandiri: ${createdUser.fullName} (@${createdUser.username}, ${norm.display})`,
    });

    return NextResponse.json(
      {
        user: {
          id: createdUser.id,
          code: createdUser.code,
          fullName: createdUser.fullName,
          username: createdUser.username,
          role: createdUser.role,
          customerId: createdUser.customerId,
          mustChangePassword: false,
        },
        redirectTo: "/booking",
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "Terjadi kesalahan saat mendaftarkan akun." },
      { status: 500 }
    );
  }
}
