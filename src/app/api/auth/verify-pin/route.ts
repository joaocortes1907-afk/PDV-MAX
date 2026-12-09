import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireApiAuth } from "@/lib/http";
import { verifyManagerPin } from "@/lib/pin";

const verifySchema = z.object({
  managerId: z.number().int().positive(),
  pin: z.string().regex(/^\d{4,6}$/, "PIN deve ter 4 a 6 dígitos"),
});

export async function POST(request: Request) {
  try {
    await requireApiAuth();
    const body = verifySchema.parse(await request.json());
    const manager = await verifyManagerPin(body.managerId, body.pin);
    return NextResponse.json({ authorized: true, manager });
  } catch (err) {
    return handleApiError(err);
  }
}
