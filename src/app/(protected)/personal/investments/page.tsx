import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { InvestmentForm } from "./investment-form";
import { Modal } from "@/components/modal";
import { EmptyState } from "@/components/form-controls";
import { IconArrowLeft, IconSwap } from "@/components/icons";

export default function PersonalInvestmentsPage() {
  return (
    <Suspense fallback={<div className="planner-loading">Cargando capital...</div>}>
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
        <IconArrowLeft size={14} />
        <span>Volver a finanzas</span>
      </Link>

      <header className="planner-page-header">
        <div>
          <p className="planner-eyebrow">Capital</p>
          <h1>Aportes y retiros</h1>
          <p>Movimientos vinculados entre tus billeteras y tus negocios.</p>
        </div>
        <Modal
          buttonLabel="Invertir capital"
          title="Aportar capital"
          subtitle="Transfiere desde una billetera personal a un emprendimiento."
          buttonClassName="basic-button basic-button-primary"
          icon={<IconSwap size={16} />}
          size="sm"
        >
          <InvestmentForm wallets={wallets} businesses={businessOptions} today={today} />
        </Modal>
      </header>

      {movementItems.length > 0 ? (
        <section className="planner-card planner-card-flush">
          <div className="p-list">
            {movementItems.map((movement) => (
              <article key={movement.id} className="p-list-row">
                <div className="p-list-main">
                  <p className="p-list-title">
                    {movement.kind === "capital_investment"
                      ? "Aporte de capital"
                      : "Retiro de utilidades"}{" "}
                    · {businessNames.get(movement.workspace_id) ?? "Emprendimiento"}
                  </p>
                  <p className="p-list-meta">
                    {movement.occurred_on}
                    {movement.note ? ` · ${movement.note}` : ""}
                  </p>
                </div>
                <p
                  className={
                    movement.kind === "capital_investment" ? "p-amount-out" : "p-amount-in"
                  }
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
          </div>
        </section>
      ) : (
        <EmptyState
          icon={<IconSwap size={18} />}
          title="Sin movimientos de capital"
          description="Usa «Invertir capital» para registrar aportes hacia tus emprendimientos."
        />
      )}
    </div>
  );
}
