"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Users } from "lucide-react";

export default function AdminEquipeClientesPage() {
  const [tab, setTab] = useState<"VENDEDORES" | "CLIENTES" | "USUARIOS">(
    "VENDEDORES"
  );
  const [userRole, setUserRole] = useState<string>("MANAGER");
  const [vendedores, setVendedores] = useState<
    Array<{ id: number; nome: string; apelidoCodigo: string | null; comissaoPct: string | null }>
  >([]);
  const [clientes, setClientes] = useState<
    Array<{ id: number; nome: string; cpf: string | null; telefone: string | null }>
  >([]);
  const [usuarios, setUsuarios] = useState<
    Array<{ id: number; nome: string; email: string; perfil: string; ativo: boolean; temPin: boolean }>
  >([]);

  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  // Forms
  const [vendNome, setVendNome] = useState("");
  const [vendCodigo, setVendCodigo] = useState("");
  const [vendComissao, setVendComissao] = useState("");

  const [cliNome, setCliNome] = useState("");
  const [cliCpf, setCliCpf] = useState("");
  const [cliTel, setCliTel] = useState("");

  const [usrNome, setUsrNome] = useState("");
  const [usrEmail, setUsrEmail] = useState("");
  const [usrSenha, setUsrSenha] = useState("");
  const [usrPin, setUsrPin] = useState("");
  const [usrPerfil, setUsrPerfil] = useState<"CASHIER" | "MANAGER" | "ADMIN">(
    "CASHIER"
  );

  const loadAll = useCallback(async () => {
    const meRes = await fetch("/api/auth/me");
    const meData = await meRes.json();
    const role = meData.user?.perfil || "MANAGER";
    setUserRole(role);

    const [vRes, cRes] = await Promise.all([
      fetch("/api/vendedores"),
      fetch("/api/clientes"),
    ]);
    setVendedores((await vRes.json()).vendedores || []);
    setClientes((await cRes.json()).clientes || []);

    if (role === "ADMIN") {
      const uRes = await fetch("/api/usuarios");
      if (uRes.ok) setUsuarios((await uRes.json()).usuarios || []);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleAddVendedor(e: FormEvent) {
    e.preventDefault();
    setError("");
    setMsg("");
    const res = await fetch("/api/vendedores", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nome: vendNome,
        apelidoCodigo: vendCodigo || null,
        comissaoPct: vendComissao ? Number(vendComissao.replace(",", ".")) : null,
      }),
    });
    const data = await res.json();
    if (!res.ok) return setError(data.error || "Erro ao cadastrar vendedor.");
    setVendNome("");
    setVendCodigo("");
    setVendComissao("");
    setMsg("Vendedor cadastrado!");
    loadAll();
  }

  async function handleAddCliente(e: FormEvent) {
    e.preventDefault();
    setError("");
    setMsg("");
    const res = await fetch("/api/clientes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nome: cliNome,
        cpf: cliCpf || null,
        telefone: cliTel || null,
      }),
    });
    const data = await res.json();
    if (!res.ok) return setError(data.error || "Erro ao cadastrar cliente.");
    setCliNome("");
    setCliCpf("");
    setCliTel("");
    setMsg("Cliente cadastrado!");
    loadAll();
  }

  async function handleAddUsuario(e: FormEvent) {
    e.preventDefault();
    setError("");
    setMsg("");
    const res = await fetch("/api/usuarios", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nome: usrNome,
        email: usrEmail,
        senha: usrSenha,
        pin: usrPin || null,
        perfil: usrPerfil,
      }),
    });
    const data = await res.json();
    if (!res.ok) return setError(data.error || "Erro ao cadastrar usuário.");
    setUsrNome("");
    setUsrEmail("");
    setUsrSenha("");
    setUsrPin("");
    setMsg("Usuário criado!");
    loadAll();
  }

  async function handleToggleUserActive(u: { id: number; ativo: boolean }) {
    setError("");
    setMsg("");
    const res = await fetch(`/api/usuarios/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ativo: !u.ativo }),
    });
    const data = await res.json();
    if (!res.ok) return setError(data.error || "Erro ao atualizar usuário.");
    setMsg(`Usuário ${u.ativo ? "desativado" : "reativado"}!`);
    loadAll();
  }

  async function handleResetPinOrPassword(u: { id: number; nome: string }) {
    const novoPin = window.prompt(
      `Novo PIN (4–6 dígitos) para ${u.nome} (deixe vazio para não alterar):`
    );
    const novaSenha = window.prompt(
      `Nova senha (mín. 6 caracteres) para ${u.nome} (deixe vazio para não alterar):`
    );
    if (!novoPin && !novaSenha) return;
    setError("");
    setMsg("");
    const payload: Record<string, string> = {};
    if (novoPin) payload.novoPin = novoPin;
    if (novaSenha) payload.novaSenha = novaSenha;
    const res = await fetch(`/api/usuarios/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) return setError(data.error || "Erro ao atualizar credenciais.");
    setMsg(`Credenciais de ${u.nome} atualizadas!`);
    loadAll();
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Users className="h-6 w-6 text-indigo-600" />
        <h1 className="text-2xl font-bold text-slate-900">
          Equipe, Clientes e Usuários
        </h1>
      </div>

      <div className="flex gap-2">
        {(["VENDEDORES", "CLIENTES"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`rounded-lg px-4 py-2 text-xs font-bold ${
              tab === t
                ? "bg-indigo-600 text-white"
                : "bg-white text-slate-700 border border-slate-200"
            }`}
          >
            {t === "VENDEDORES" ? "Vendedores" : "Clientes"}
          </button>
        ))}
        {userRole === "ADMIN" && (
          <button
            type="button"
            onClick={() => setTab("USUARIOS")}
            className={`rounded-lg px-4 py-2 text-xs font-bold ${
              tab === "USUARIOS"
                ? "bg-indigo-600 text-white"
                : "bg-white text-slate-700 border border-slate-200"
            }`}
          >
            Usuários & PINs
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">
          {error}
        </div>
      )}
      {msg && (
        <div className="rounded-lg bg-emerald-50 px-4 py-2 text-sm text-emerald-700">
          {msg}
        </div>
      )}

      {tab === "VENDEDORES" && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddVendedor}
            className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-4"
          >
            <input
              type="text"
              required
              placeholder="Nome do vendedor"
              value={vendNome}
              onChange={(e) => setVendNome(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="Código rápido (ex: ANA)"
              value={vendCodigo}
              onChange={(e) => setVendCodigo(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="Comissão % (vazio = padrão)"
              value={vendComissao}
              onChange={(e) => setVendComissao(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="rounded-lg bg-indigo-600 py-2 text-sm font-semibold text-white"
            >
              Cadastrar Vendedor
            </button>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2">Nome</th>
                  <th className="py-2">Código</th>
                  <th className="py-2">Comissão</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {vendedores.map((v) => (
                  <tr key={v.id}>
                    <td className="py-2 font-medium">{v.nome}</td>
                    <td className="py-2 font-mono text-xs">
                      {v.apelidoCodigo || "—"}
                    </td>
                    <td className="py-2 text-xs">
                      {v.comissaoPct ? `${v.comissaoPct}%` : "Padrão da loja"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "CLIENTES" && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddCliente}
            className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-4"
          >
            <input
              type="text"
              required
              placeholder="Nome do cliente"
              value={cliNome}
              onChange={(e) => setCliNome(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="CPF"
              value={cliCpf}
              onChange={(e) => setCliCpf(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="Telefone / WhatsApp"
              value={cliTel}
              onChange={(e) => setCliTel(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="rounded-lg bg-indigo-600 py-2 text-sm font-semibold text-white"
            >
              Cadastrar Cliente
            </button>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2">Nome</th>
                  <th className="py-2">CPF</th>
                  <th className="py-2">Telefone</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {clientes.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2 font-medium">{c.nome}</td>
                    <td className="py-2 font-mono text-xs">{c.cpf || "—"}</td>
                    <td className="py-2 text-xs">{c.telefone || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "USUARIOS" && userRole === "ADMIN" && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddUsuario}
            className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-3"
          >
            <input
              type="text"
              required
              placeholder="Nome"
              value={usrNome}
              onChange={(e) => setUsrNome(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="email"
              required
              placeholder="E-mail"
              value={usrEmail}
              onChange={(e) => setUsrEmail(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="password"
              required
              placeholder="Senha (mín. 6)"
              value={usrSenha}
              onChange={(e) => setUsrSenha(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              value={usrPerfil}
              onChange={(e) =>
                setUsrPerfil(e.target.value as "CASHIER" | "MANAGER" | "ADMIN")
              }
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="CASHIER">Caixa (CASHIER)</option>
              <option value="MANAGER">Gerente (MANAGER)</option>
              <option value="ADMIN">Administrador (ADMIN)</option>
            </select>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              placeholder="PIN (4–6 dígitos, p/ Manager/Admin)"
              value={usrPin}
              onChange={(e) => setUsrPin(e.target.value.replace(/\D/g, ""))}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="rounded-lg bg-indigo-600 py-2 text-sm font-semibold text-white"
            >
              Criar Usuário
            </button>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2">Nome</th>
                  <th className="py-2">E-mail</th>
                  <th className="py-2">Perfil</th>
                  <th className="py-2">PIN Configurado</th>
                  <th className="py-2">Status</th>
                  <th className="py-2 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {usuarios.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2 font-medium">{u.nome}</td>
                    <td className="py-2 text-xs">{u.email}</td>
                    <td className="py-2 text-xs font-bold">{u.perfil}</td>
                    <td className="py-2 text-xs">
                      {u.temPin ? "Sim" : "Não"}
                    </td>
                    <td className="py-2 text-xs">
                      <span
                        className={`rounded-full px-2 py-0.5 font-semibold ${
                          u.ativo
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        {u.ativo ? "Ativo" : "Inativo"}
                      </span>
                    </td>
                    <td className="py-2 text-right">
                      <div className="inline-flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleResetPinOrPassword(u)}
                          className="rounded border border-slate-300 px-2 py-1 text-xs hover:bg-slate-50"
                        >
                          Reset Senha/PIN
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleUserActive(u)}
                          className="rounded bg-slate-100 px-2 py-1 text-xs hover:bg-slate-200"
                        >
                          {u.ativo ? "Desativar" : "Reativar"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
