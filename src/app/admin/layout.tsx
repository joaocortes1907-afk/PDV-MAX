import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { configuracoesLoja } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { AdminShell } from "@/components/admin/AdminShell";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.perfil === "CASHIER") redirect("/pdv");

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
    <AdminShell user={user} nomeLoja={nomeLoja}>
      {children}
    </AdminShell>
  );
}
