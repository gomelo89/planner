import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { WithdrawalForm } from "./withdrawal-form";
import { Modal } from "@/components/modal";

type CapitalPageProps = {
  params: Promise<{ id: string }>;
};

export default function BusinessCapitalPage({ params }: CapitalPageProps) {
  return (
    <Suspense fallback={<main className="grid min-h-screen place-items-center bg-[#f4f6f2]">Cargando capital...</main>}>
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
      <main className="min-h-screen bg-[#f4f6f2] px-5 py-8">
        <div className="mx-auto max-w-3xl rounded-2xl border border-[#e3e9e1] bg-white p-6">
          <p className="text-sm text-[#68776d]">
            Solo el administrador puede retirar utilidades de este emprendimiento.
          </p>
          <Link
            href={`/businesses/${id}`}
            className="mt-4 inline-flex text-sm font-medium text-[#477052] hover:underline"
          >
            Volver al emprendimiento
          </Link>
        </div>
      </main>
    );
  }

  const transactions = transactionsResult.data ?? [];
  const movements = movementsResult.data ?? [];

  const profitWithdrawals = movements
    .filter((movement) => movement.kind === "profit_withdrawal")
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
  const { data: ownedWallets } =
    personalAccount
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
    <main>
      <div>
        <Link
          href={`/businesses/${id}`}
          className="text-sm font-medium text-[#477052] hover:underline"
        >
          ← Volver a {business.name}
        </Link>
        <header className="mt-5">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#758279]">
            Capital · {business.default_currency}
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">{business.name}</h1>
        </header>

        <nav className="basic-subnav" aria-label="Acciones de capital">
          <Modal
            buttonLabel="Retirar utilidades"
            title="Retirar utilidades al hogar"
            buttonClassName="basic-button basic-button-primary"
          >
            <WithdrawalForm
              businessId={id}
              wallets={wallets}
              today={today}
              currency={business.default_currency}
              availableProfit={Math.max(0, availableProfit)}
            />
          </Modal>
        </nav>

        <section className="mt-5 rounded-2xl border border-[#e3e9e1] bg-white p-5 sm:p-6">
          <h2 className="text-lg font-semibold">Movimientos de capital</h2>
          <div className="mt-4 divide-y divide-[#edf0ec]">
            {movements.map((movement) => (
              <article key={movement.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div>
                  <p className="text-sm font-medium text-[#405247]">
                    {movement.kind === "capital_investment"
                      ? "Aporte recibido"
                      : "Retiro de utilidades"}
                  </p>
                  <p className="mt-1 text-xs text-[#7a877e]">
                    {movement.occurred_on}
                    {movement.note ? ` · ${movement.note}` : ""}
                  </p>
                </div>
                <p
                  className={`font-semibold ${
                    movement.kind === "capital_investment"
                      ? "text-[#477052]"
                      : "text-[#8a5148]"
                  }`}
                >
                  {movement.kind === "capital_investment" ? "+" : "-"}{formatMoney(Number(movement.amount))}
                </p>
              </article>
            ))}
            {movements.length === 0 && (
              <p className="py-5 text-sm text-[#7a877e]">
                No hay aportes ni retiros registrados.
              </p>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
