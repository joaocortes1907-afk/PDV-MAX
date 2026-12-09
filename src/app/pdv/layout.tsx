import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { configuracoesLoja } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { PdvNavbar } from "@/components/pdv/PdvNavbar";

export default async function PdvLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  let nomeLoja: string | null = null;
  try {
    const [cfg] = await db
      .select({ nomeLoja: configuracoesLoja.nomeLoja })
      .from(configuracoesLoja)
      .where(eq(configuracoesLoja.id, 1));
    nomeLoja = cfg?.nomeLoja ?? null;
  } catch {
    nomeLoja = null;
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-100">
      <PdvNavbar user={user} nomeLoja={nomeLoja} />
      <div className="flex-1">{children}</div>
    </div>
  );
}
