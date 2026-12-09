import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireApiAuth } from "@/lib/http";
import { openCashSession } from "@/services/caixa.service";

const openSchema = z.object({
  fundoInicialCentavos: z.number().int().min(0),
});

export async function POST(request: Request) {
  try {
    const user = await requireApiAuth();
    const body = openSchema.parse(await request.json());
    const session = await openCashSession(user.id, body.fundoInicialCentavos);
    return NextResponse.json({ session }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
