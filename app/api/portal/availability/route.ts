import { NextResponse } from "next/server";
import { getPublicTableAvailability } from "@/lib/services/portal-service";

export async function GET() {
  const payload = await getPublicTableAvailability();
  return NextResponse.json(payload);
}
