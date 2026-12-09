import { NextResponse } from "next/server";
import { handleApiError, requireApiAuth } from "@/lib/http";
import { listCashSessions } from "@/services/caixa.service";

export async function GET() {
  try {
    await requireApiAuth(["MANAGER", "ADMIN"]);
    const sessions = await listCashSessions(50);
    return NextResponse.json({ sessions });
  } catch (err) {
    return handleApiError(err);
  }
}
