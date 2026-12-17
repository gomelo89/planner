import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  FinancialAccountForm,
  PersonalBudgetForm,
  PersonalCategoryForm,
  PersonalTransactionForm,
} from "./finance-forms";
import { Modal } from "@/components/modal";

type PersonalFinancePageProps = {
  searchParams: Promise<{ month?: string | string[] }>;
};

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function parseMonth(month: string) {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const monthNumber = Number(match[2]);
  if (year < 2000 || year > 2100 || monthNumber < 1 || monthNumber > 12) {
    return null;
  }
  const periodStart = `${match[1]}-${match[2]}-01`;
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return {
    periodStart,
    periodEnd: `${match[1]}-${match[2]}-${String(lastDay).padStart(2, "0")}`,
  };
}

function formatMoney(value: number | string, currency: string) {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(Number(value));
}

export default function PersonalFinancePage({ searchParams }: PersonalFinancePageProps) {
  return (
    <Suspense
      fallback={
        <main className="grid min-h-screen place-items-center bg-[#f4f6f2] text-sm text-[#68776d]">
          Cargando tus finanzas...
        </main>
      }
    >
      <PersonalFinanceDetails searchParams={searchParams} />
    </Suspense>
  );
}

async function PersonalFinanceDetails({ searchParams }: PersonalFinancePageProps) {
  const [user, query] = await Promise.all([requireUser(), searchParams]);
  const supabase = await createClient();
  const { data: account, error: accountError } = await supabase
    .from("personal_accounts")
    .select("id, default_currency")
    .eq("user_id", user.id)
    .maybeSingle();

  if (accountError) {
    throw accountError;
  }
  if (!account) {
    throw new Error("No se encontró la cuenta personal.");
  }

  const currentMonth = new Date().toISOString().slice(0, 7);
  const requestedMonth = firstValue(query.month);
  const period = parseMonth(requestedMonth ?? currentMonth);
  const month = period ? requestedMonth ?? currentMonth : currentMonth;
  const safePeriod = parseMonth(month);

  if (!safePeriod) {
    throw new Error("No se pudo determinar el mes financiero.");
  }

  const [
    financialAccountsResult,
    categoriesResult,
    transactionsResult,
    balanceTransactionsResult,
    budgetsResult,
  ] = await Promise.all([
    supabase
      .from("financial_accounts")
      .select("id, name, opening_balance, currency_code")
      .eq("personal_account_id", account.id)
      .order("name", { ascending: true }),
    supabase
      .from("categories")
      .select("id, name, kind, parent_category_id")
      .eq("personal_account_id", account.id)
      .is("workspace_id", null)
      .order("kind", { ascending: true })
      .order("name", { ascending: true }),
    supabase
      .from("transactions")
      .select(
        "id, direction, amount, currency_code, occurred_on, note, category_id, financial_account_id",
      )
      .eq("personal_account_id", account.id)
      .is("workspace_id", null)
      .eq("status", "active")
      .gte("occurred_on", safePeriod.periodStart)
      .lte("occurred_on", safePeriod.periodEnd)
      .order("occurred_on", { ascending: false }),
    supabase
      .from("transactions")
      .select("financial_account_id, currency_code, direction, amount")
      .eq("personal_account_id", account.id)
      .is("workspace_id", null)
      .eq("status", "active"),
    supabase
      .from("budget_progress")
      .select("*")
      .eq("personal_account_id", account.id)
      .eq("period_start", safePeriod.periodStart)
      .order("category_id", { ascending: true }),
  ]);

  for (const result of [
    financialAccountsResult,
    categoriesResult,
    transactionsResult,
    balanceTransactionsResult,
    budgetsResult,
  ]) {
    if (result.error) {
      throw result.error;
    }
  }

  const financialAccounts = financialAccountsResult.data ?? [];
  const categories = categoriesResult.data ?? [];
  const transactions = transactionsResult.data ?? [];
  const balanceTransactions = balanceTransactionsResult.data ?? [];
  const budgets = budgetsResult.data ?? [];
  const categoryById = new Map(categories.map((category) => [category.id, category]));
  const accountById = new Map(
    financialAccounts.map((financialAccount) => [
      financialAccount.id,
      financialAccount,
    ]),
  );

  const expenseCategories = categories
    .filter((category) => category.kind === "expense")
    .map((category) => ({
      id: category.id,
      label: category.name,
    }));
  const incomeCategories = categories
    .filter((category) => category.kind === "income")
    .map((category) => ({
      id: category.id,
      label: category.name,
    }));
  const roots = categories
    .filter((category) => category.parent_category_id === null)
    .map((category) => ({
      id: category.id,
      name: category.name,
      kind: category.kind,
    }));

  const accountOptions = financialAccounts.map((financialAccount) => ({
    id: financialAccount.id,
    name: financialAccount.name,
    currencyCode: financialAccount.currency_code,
  }));

  const monthLabel = new Intl.DateTimeFormat("es-CO", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${month}-01T00:00:00.000Z`));
  const capitalizedMonth = monthLabel[0].toUpperCase() + monthLabel.slice(1);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <main>
      <div>
        <Link
          href="/"
          className="text-sm font-medium text-[#477052] hover:underline"
        >
          ← Volver al resumen
        </Link>
        <header className="mt-5">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#758279]">
            Espacio personal
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">
            Mis finanzas
          </h1>
          <p className="mt-2 text-sm leading-6 text-[#68776d]">
            Información privada protegida por tu cuenta. Los hogares y emprendimientos no
            pueden ver estos datos.
          </p>
          <Link
            href="/personal/investments"
            className="mt-4 inline-flex rounded-xl border border-[#cbd9cb] px-4 py-3 text-sm font-semibold text-[#214b37] hover:bg-[#eff4ef]"
          >
            Aportes y retiros
          </Link>
        </header>

        <nav className="basic-subnav" aria-label="Secciones de finanzas personales">
          <Modal buttonLabel="Crear billetera" title="Nueva billetera">
            <FinancialAccountForm />
          </Modal>
          <Modal buttonLabel="Crear categoría" title="Nueva categoría personal">
            <PersonalCategoryForm roots={roots} />
          </Modal>
          <Modal buttonLabel="Registrar movimiento" title="Nuevo ingreso o gasto" buttonClassName="basic-button basic-button-primary">
            <PersonalTransactionForm
              accounts={accountOptions}
              incomeCategories={incomeCategories}
              expenseCategories={expenseCategories}
              today={today}
            />
          </Modal>
          <Modal buttonLabel="Definir presupuesto" title="Presupuesto mensual">
            <PersonalBudgetForm
              expenseCategories={expenseCategories}
              month={month}
            />
          </Modal>
          <Link href="/personal/investments" className="basic-secondary-button">
            Capital
          </Link>
        </nav>

        <section className="mt-7 grid gap-4 sm:grid-cols-2">
          {financialAccounts.map((financialAccount) => {
            const movementTotal = balanceTransactions
              .filter(
                (transaction) =>
                  transaction.financial_account_id === financialAccount.id &&
                  transaction.currency_code === financialAccount.currency_code,
              )
              .reduce((total, transaction) => {
                const amount = Number(transaction.amount);
                return total + (transaction.direction === "income" ? amount : -amount);
              }, 0);
            const balance =
              Number(financialAccount.opening_balance) + movementTotal;

            return (
              <article
                key={financialAccount.id}
                className="rounded-2xl border border-[#e3e9e1] bg-white p-5"
              >
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#758279]">
                  {financialAccount.currency_code}
                </p>
                <h2 className="mt-2 text-lg font-semibold">{financialAccount.name}</h2>
                <p className="mt-3 text-2xl font-semibold tracking-tight text-[#193f30]">
                  {formatMoney(balance, financialAccount.currency_code)}
                </p>
                <p className="mt-2 text-xs text-[#7a877e]">
                  Saldo inicial{" "}
                  {formatMoney(
                    financialAccount.opening_balance,
                    financialAccount.currency_code,
                  )}
                  {" · movimientos activos históricos"}
                </p>
              </article>
            );
          })}
          {financialAccounts.length === 0 && (
            <p className="rounded-2xl border border-dashed border-[#d9e2d8] bg-white px-5 py-8 text-sm text-[#7a877e] sm:col-span-2">
              Crea una billetera para comenzar a registrar ingresos y gastos.
            </p>
          )}
        </section>

        <section className="mt-5 grid gap-5 xl:grid-cols-2">
          <article className="rounded-2xl border border-[#e3e9e1] bg-white p-5 sm:p-6">
            <h2 className="text-lg font-semibold">Categorías registradas</h2>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {categories.map((category) => (
                <div
                  key={category.id}
                  className="rounded-xl bg-[#fafbf9] px-3 py-3"
                >
                  <p className="text-sm font-medium text-[#405247]">{category.name}</p>
                  <p className="mt-1 text-xs text-[#7a877e]">
                    {category.kind === "income" ? "Ingreso" : "Gasto"}
                  </p>
                </div>
              ))}
              {categories.length === 0 && (
                <p className="text-sm text-[#7a877e]">Aún no hay categorías personales.</p>
              )}
            </div>
          </article>
        </section>

        <section className="mt-5 rounded-2xl border border-[#e3e9e1] bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#758279]">
                Movimientos
              </p>
              <h2 className="mt-2 text-lg font-semibold">{capitalizedMonth}</h2>
            </div>
            <form action="/personal/finance" method="get" className="flex items-end gap-2">
              <label className="block">
                <span className="text-xs font-medium text-[#68776d]">Cambiar mes</span>
                <input
                  className="mt-1 rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3 py-2 text-sm"
                  defaultValue={month}
                  max="2100-12"
                  min="2000-01"
                  name="month"
                  type="month"
                />
              </label>
              <button
                className="rounded-xl border border-[#cbd9cb] px-3 py-2 text-sm font-semibold text-[#214b37] hover:bg-[#eff4ef]"
                type="submit"
              >
                Ver
              </button>
            </form>
          </div>

          <div className="mt-6 divide-y divide-[#edf0ec]">
            {transactions.map((transaction) => {
              const category = categoryById.get(transaction.category_id);
              const financialAccount = accountById.get(transaction.financial_account_id);

              return (
                <article
                  key={transaction.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-4"
                >
                  <div>
                    <p className="text-sm font-medium text-[#405247]">
                      {category?.name ?? "Categoría"} ·{" "}
                      {transaction.direction === "income" ? "Ingreso" : "Gasto"}
                    </p>
                    <p className="mt-1 text-xs text-[#7a877e]">
                      {financialAccount?.name ?? "Billetera"} · {transaction.occurred_on}
                      {transaction.note ? ` · ${transaction.note}` : ""}
                    </p>
                  </div>
                  <p
                    className={`font-semibold ${
                      transaction.direction === "income"
                        ? "text-[#477052]"
                        : "text-[#8a5148]"
                    }`}
                  >
                    {transaction.direction === "income" ? "+" : "-"}
                    {formatMoney(transaction.amount, transaction.currency_code)}
                  </p>
                </article>
              );
            })}
            {transactions.length === 0 && (
              <p className="py-5 text-sm text-[#7a877e]">
                No hay movimientos activos en este mes.
              </p>
            )}
          </div>
        </section>

        <section className="mt-5 rounded-2xl border border-[#e3e9e1] bg-white p-5 sm:p-6">
          <div className="grid gap-5 xl:grid-cols-[0.8fr_1.2fr]">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#758279]">
                Presupuesto
              </p>
              <h2 className="mt-2 text-lg font-semibold">{capitalizedMonth}</h2>
            </div>
            <div>
              <h2 className="text-lg font-semibold">Avance por categoría</h2>
              <div className="mt-4 space-y-3">
                {budgets.map((budget) => {
                  const category = categoryById.get(budget.category_id);
                  const spent = Number(budget.spent);
                  const limit = Number(budget.amount_limit);
                  const available = Math.max(limit - spent, 0);
                  const percentage = limit > 0 ? Math.round((spent / limit) * 100) : 0;

                  return (
                    <article
                      key={budget.budget_id}
                      className="rounded-xl border border-[#edf0ec] p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <p className="text-sm font-medium text-[#405247]">
                          {category?.name ?? "Categoría"}
                        </p>
                        <span className="text-sm font-semibold text-[#477052]">
                          {percentage}%
                        </span>
                      </div>
                      <div className="mt-3 grid grid-cols-3 gap-3 text-sm">
                        <div>
                          <p className="text-xs text-[#7a877e]">Asignado</p>
                          <p className="mt-1 font-semibold">{formatMoney(limit, budget.currency_code)}</p>
                        </div>
                        <div>
                          <p className="text-xs text-[#7a877e]">Gastado</p>
                          <p className="mt-1 font-semibold">{formatMoney(spent, budget.currency_code)}</p>
                        </div>
                        <div>
                          <p className="text-xs text-[#7a877e]">Disponible</p>
                          <p className="mt-1 font-semibold">{formatMoney(available, budget.currency_code)}</p>
                        </div>
                      </div>
                    </article>
                  );
                })}
                {budgets.length === 0 && (
                  <p className="rounded-xl bg-[#fafbf9] px-4 py-5 text-sm text-[#7a877e]">
                    No hay presupuestos personales en este mes.
                  </p>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
