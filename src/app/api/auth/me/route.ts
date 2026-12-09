import { NextResponse } from "next/server";
import { requireApiAuth, handleApiError } from "@/lib/http";

export async function GET() {
  try {
    const user = await requireApiAuth();
    return NextResponse.json({ user });
  } catch (err) {
    return handleApiError(err);
  }
}
