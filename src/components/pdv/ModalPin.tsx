"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ShieldAlert, X } from "lucide-react";

interface ManagerOption {
  id: number;
  nome: string;
  perfil: string;
}

export function ModalPin({
  open,
  title = "Autorização Necessária",
  description,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title?: string;
  description: string;
  onClose: () => void;
  onConfirm: (auth: { managerId: number; pin: string }) => Promise<void> | void;
}) {
  const [managers, setManagers] = useState<ManagerOption[]>([]);
  const [managerId, setManagerId] = useState<number>(0);
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPin("");
    setError("");
    fetch("/api/auth/managers")
      .then((r) => r.json())
      .then((data) => {
        const list: ManagerOption[] = data.managers || [];
        setManagers(list);
        if (list.length > 0) setManagerId(list[0].id);
      })
      .catch(() => setError("Não foi possível carregar gestores."));
  }, [open]);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!managerId) {
      setError("Selecione um gestor.");
      return;
    }
    if (!/^\d{4,6}$/.test(pin)) {
      setError("Digite um PIN numérico de 4 a 6 dígitos.");
      return;
    }
    setLoading(true);
    try {
      const verifyRes = await fetch("/api/auth/verify-pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ managerId, pin }),
      });
      const verifyData = await verifyRes.json();
      if (!verifyRes.ok) {
        setError(verifyData.error || "PIN inválido.");
        return;
      }
      await onConfirm({ managerId, pin });
    } catch {
      setError("Erro ao validar PIN.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
        <div className="mb-4 flex items-start justify-between">
          <div className="flex items-center gap-2 text-amber-600">
            <ShieldAlert className="h-5 w-5" />
            <h2 className="text-lg font-bold text-slate-900">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mb-4 text-sm text-slate-600">{description}</p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Gestor Autorizador (Gerente / Admin)
            </label>
            <select
              value={managerId}
              onChange={(e) => setManagerId(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            >
              {managers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nome} ({m.perfil})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              PIN Numérico (4 a 6 dígitos)
            </label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              autoFocus
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
              placeholder="••••"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-center font-mono text-lg tracking-widest focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
            >
              {loading ? "Validando..." : "Autorizar"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
