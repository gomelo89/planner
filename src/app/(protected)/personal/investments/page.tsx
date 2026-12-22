import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { InvestmentForm } from "./investment-form";
import { Modal } from "@/components/modal";
import { IconArrowLeft, IconSwap } from "@/components/icons";

export default function PersonalInvestmentsPage() {
  return (
    <Suspense fallback={<div className="planner-loading">Cargando inversiones...</div>}>
      <PersonalInvestments />
    </Suspense>
  );
}

async function PersonalInvestments() {
  const user = await requireUser();
  const supabase = await createClient();
  const { data: account, error: accountError } = await supabase
    .from("personal_accounts")
    .select("id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (accountError) throw accountError;
  if (!account) throw new Error("No se encontró la cuenta personal.");

  const [walletsResult, membershipsResult, movementsResult] = await Promise.all([
    supabase
      .from("financial_accounts")
      .select("id, name, currency_code")
      .eq("personal_account_id", account.id)
      .order("name", { ascending: true }),
    supabase
      .from("workspace_memberships")
      .select("workspace_id")
      .eq("user_id", user.id)
      .eq("status", "active"),
    supabase
      .from("business_capital_movements")
      .select("id, workspace_id, kind, amount, currency_code, occurred_on, note")
      .eq("personal_account_id", account.id)
      .eq("status", "active")
      .order("occurred_on", { ascending: false }),
  ]);
  if (walletsResult.error) throw walletsResult.error;
  if (membershipsResult.error) throw membershipsResult.error;
  if (movementsResult.error) throw movementsResult.error;

  const memberships = membershipsResult.data ?? [];
  const businessIds = [...new Set(memberships.map((membership) => membership.workspace_id))];
  const { data: businesses, error: businessesError } =
    businessIds.length > 0
      ? await supabase
          .from("workspaces")
          .select("id, name, kind, default_currency")
          .in("id", businessIds)
          .eq("kind", "business")
          .order("name", { ascending: true })
      : { data: [], error: null };
  if (businessesError) throw businessesError;

  const wallets = (walletsResult.data ?? []).map((wallet) => ({
    id: wallet.id,
    name: wallet.name,
    currency: wallet.currency_code,
  }));
  const businessOptions = (businesses ?? []).map((business) => ({
    id: business.id,
    name: business.name,
    currency: business.default_currency,
  }));
  const movementItems = movementsResult.data ?? [];
  const businessNames = new Map(
    (businesses ?? []).map((business) => [business.id, business.name]),
  );
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div>
      <Link href="/personal/finance" className="planner-back-link">
        <IconArrowLeft size={15} />
        <span>Volver a mis finanzas</span>
      </Link>

      <header className="planner-page-header">
        <div>
          <p className="planner-eyebrow">Espacio personal</p>
          <h1>Aportes y retiros</h1>
          <p>
            Invierte capital desde una billetera personal y consulta los movimientos vinculados
            con tus emprendimientos.
          </p>
        </div>
        <Modal
          buttonLabel="Invertir capital"
          title="Aportar capital a un emprendimiento"
          buttonClassName="basic-button basic-button-primary"
          icon={<IconSwap size={17} />}
        >
          <InvestmentForm wallets={wallets} businesses={businessOptions} today={today} />
        </Modal>
      </header>

      <section className="planner-card">
        <div className="planner-card-header">
          <div>
            <p className="planner-eyebrow">Historial</p>
            <h2>Movimientos de capital</h2>
          </div>
          <span className="planner-pill neutral">{movementItems.length}</span>
        </div>
        <div className="divide-y divide-[#ecf0ea]">
          {movementItems.map((movement) => (
            <article
              key={movement.id}
              className="flex items-center justify-between gap-3 py-3"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#1b2b21]">
                  {movement.kind === "capital_investment"
                    ? "Aporte de capital"
                    : "Retiro de utilidades"}{" "}
                  · {businessNames.get(movement.workspace_id) ?? "Emprendimiento"}
                </p>
                <p className="mt-0.5 text-xs text-[#66756b]">
                  {movement.occurred_on}
                  {movement.note ? ` · ${movement.note}` : ""}
                </p>
              </div>
              <p
                className={`shrink-0 text-sm font-bold tabular-nums ${
                  movement.kind === "capital_investment" ? "text-[#b42318]" : "text-[#1f6f54]"
                }`}
              >
                {movement.kind === "capital_investment" ? "-" : "+"}
                {new Intl.NumberFormat("es-CO", {
                  style: "currency",
                  currency: movement.currency_code,
                  maximumFractionDigits: 2,
                }).format(Number(movement.amount))}
              </p>
            </article>
          ))}
          {movementItems.length === 0 && (
            <p className="planner-empty py-4">
              Todavía no hay aportes ni retiros registrados.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
