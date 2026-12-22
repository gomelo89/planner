import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { WithdrawalForm } from "./withdrawal-form";
import { Modal } from "@/components/modal";
import {
  IconArrowLeft,
  IconChart,
  IconSwap,
  IconTrendingDown,
  IconTrendingUp,
} from "@/components/icons";

type CapitalPageProps = {
  params: Promise<{ id: string }>;
};

export default function BusinessCapitalPage({ params }: CapitalPageProps) {
  return (
    <Suspense fallback={<div className="planner-loading">Cargando capital...</div>}>
      <BusinessCapital params={params} />
    </Suspense>
  );
}

async function BusinessCapital({ params }: CapitalPageProps) {
  const { id } = await params;
  const user = await requireUser();
  const supabase = await createClient();
  const { data: business, error: businessError } = await supabase
    .from("workspaces")
    .select("id, name, kind, default_currency")
    .eq("id", id)
    .maybeSingle();
  if (businessError) throw businessError;
  if (!business || business.kind !== "business") notFound();

  const [permissionResult, membershipResult, transactionsResult, movementsResult] =
    await Promise.all([
      supabase.rpc("has_workspace_permission", {
        p_workspace_id: id,
        p_permission_code: "business:capital.manage",
      }),
      supabase
        .from("workspace_memberships")
        .select("id")
        .eq("workspace_id", id)
        .eq("user_id", user.id)
        .eq("status", "active")
        .maybeSingle(),
      supabase
        .from("transactions")
        .select("id, direction, amount")
        .eq("workspace_id", id)
        .is("personal_account_id", null)
        .eq("status", "active"),
      supabase
        .from("business_capital_movements")
        .select("id, kind, amount, currency_code, occurred_on, note, business_transaction_id")
        .eq("workspace_id", id)
        .eq("status", "active")
        .order("occurred_on", { ascending: false }),
    ]);

  if (permissionResult.error) throw permissionResult.error;
  if (membershipResult.error) throw membershipResult.error;
  if (transactionsResult.error) throw transactionsResult.error;
  if (movementsResult.error) throw movementsResult.error;

  const canManage = Boolean(permissionResult.data && membershipResult.data);
  if (!canManage) {
    return (
      <div className="planner-card">
        <p className="planner-empty">
          Solo el administrador puede retirar utilidades de este emprendimiento.
        </p>
        <Link href={`/businesses/${id}`} className="planner-back-link mt-3 mb-0">
          <IconArrowLeft size={15} />
          <span>Volver al emprendimiento</span>
        </Link>
      </div>
    );
  }

  const transactions = transactionsResult.data ?? [];
  const movements = movementsResult.data ?? [];
  const profitWithdrawals = movements
    .filter((movement) => movement.kind === "profit_withdrawal")
    .reduce((sum, movement) => sum + Number(movement.amount), 0);
  const capitalInvestments = movements
    .filter((movement) => movement.kind === "capital_investment")
    .reduce((sum, movement) => sum + Number(movement.amount), 0);

  const capitalMovementTransactionIds = new Set(
    movements.map((movement) => movement.business_transaction_id),
  );
  const regularIncome = transactions
    .filter(
      (transaction) =>
        transaction.direction === "income" &&
        !capitalMovementTransactionIds.has(transaction.id),
    )
    .reduce((sum, transaction) => sum + Number(transaction.amount), 0);
  const regularExpenses = transactions
    .filter(
      (transaction) =>
        transaction.direction === "expense" &&
        !capitalMovementTransactionIds.has(transaction.id),
    )
    .reduce((sum, transaction) => sum + Number(transaction.amount), 0);
  const availableProfit = regularIncome - regularExpenses - profitWithdrawals;

  const { data: personalAccount } = await supabase
    .from("personal_accounts")
    .select("id")
    .eq("user_id", user.id)
    .maybeSingle();
  const { data: ownedWallets } = personalAccount
    ? await supabase
        .from("financial_accounts")
        .select("id, name, currency_code")
        .eq("personal_account_id", personalAccount.id)
        .eq("currency_code", business.default_currency)
        .order("name", { ascending: true })
    : { data: [] };

  const wallets = (ownedWallets ?? []).map((wallet) => ({
    id: wallet.id,
    name: wallet.name,
    currency: wallet.currency_code,
  }));
  const today = new Date().toISOString().slice(0, 10);
  const formatMoney = (value: number) =>
    new Intl.NumberFormat("es-CO", {
      style: "currency",
      currency: business.default_currency,
      maximumFractionDigits: 2,
    }).format(value);

  return (
    <div>
      <Link href={`/businesses/${id}`} className="planner-back-link">
        <IconArrowLeft size={15} />
        <span>Volver a {business.name}</span>
      </Link>

      <header className="planner-page-header">
        <div>
          <p className="planner-eyebrow">Capital · {business.default_currency}</p>
          <h1>{business.name}</h1>
        </div>
        <Modal
          buttonLabel="Retirar utilidades"
          title="Retirar utilidades al hogar"
          buttonClassName="basic-button basic-button-primary"
          icon={<IconSwap size={17} />}
        >
          <WithdrawalForm
            businessId={id}
            wallets={wallets}
            today={today}
            currency={business.default_currency}
            availableProfit={Math.max(0, availableProfit)}
          />
        </Modal>
      </header>

      <section className="planner-kpi-grid">
        <article className="planner-kpi-card income-kpi">
          <div className="planner-kpi-top">
            <span>Utilidad disponible</span>
            <span className="planner-kpi-icon">
              <IconChart size={16} />
            </span>
          </div>
          <strong>{formatMoney(Math.max(0, availableProfit))}</strong>
          <small>Para retirar</small>
        </article>
        <article className="planner-kpi-card balance-kpi">
          <div className="planner-kpi-top">
            <span>Aportes recibidos</span>
            <span className="planner-kpi-icon">
              <IconTrendingUp size={16} />
            </span>
          </div>
          <strong>{formatMoney(capitalInvestments)}</strong>
          <small>Histórico</small>
        </article>
        <article className="planner-kpi-card expense-kpi">
          <div className="planner-kpi-top">
            <span>Utilidades retiradas</span>
            <span className="planner-kpi-icon">
              <IconTrendingDown size={16} />
            </span>
          </div>
          <strong>{formatMoney(profitWithdrawals)}</strong>
          <small>Histórico</small>
        </article>
        <article className="planner-kpi-card alert-kpi">
          <div className="planner-kpi-top">
            <span>Operación neta</span>
            <span className="planner-kpi-icon">
              <IconSwap size={16} />
            </span>
          </div>
          <strong>{formatMoney(regularIncome - regularExpenses)}</strong>
          <small>Ingresos menos gastos</small>
        </article>
      </section>

      <section className="planner-card">
        <div className="planner-card-header">
          <div>
            <p className="planner-eyebrow">Auditoría</p>
            <h2>Movimientos de capital</h2>
          </div>
          <span className="planner-pill neutral">{movements.length}</span>
        </div>
        <div className="divide-y divide-[#ecf0ea]">
          {movements.map((movement) => (
            <article
              key={movement.id}
              className="flex items-center justify-between gap-3 py-3"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#1b2b21]">
                  {movement.kind === "capital_investment"
                    ? "Aporte recibido"
                    : "Retiro de utilidades"}
                </p>
                <p className="mt-0.5 text-xs text-[#66756b]">
                  {movement.occurred_on}
                  {movement.note ? ` · ${movement.note}` : ""}
                </p>
              </div>
              <p
                className={`shrink-0 text-sm font-bold tabular-nums ${
                  movement.kind === "capital_investment" ? "text-[#1f6f54]" : "text-[#b42318]"
                }`}
              >
                {movement.kind === "capital_investment" ? "+" : "-"}
                {formatMoney(Number(movement.amount))}
              </p>
            </article>
          ))}
          {movements.length === 0 && (
            <p className="planner-empty py-4">No hay aportes ni retiros registrados.</p>
          )}
        </div>
      </section>
    </div>
  );
}
