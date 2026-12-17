import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import {
  BusinessBudgetForm,
  BusinessCategoryForm,
  BusinessTransactionForm,
} from "./finance-forms";
import { Modal } from "@/components/modal";

type BusinessFinanceProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ month?: string | string[] }>;
};

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function parseMonth(month: string) {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) return null;
  const year = Number(match[1]);
  const monthNumber = Number(match[2]);
  if (year < 2000 || year > 2100 || monthNumber < 1 || monthNumber > 12) return null;
  const periodStart = `${match[1]}-${match[2]}-01`;
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return {
    periodStart,
    periodEnd: `${match[1]}-${match[2]}-${String(lastDay).padStart(2, "0")}`,
  };
}

export default function BusinessFinancePage(props: BusinessFinanceProps) {
  return (
    <Suspense fallback={<main className="grid min-h-screen place-items-center bg-[#f4f6f2]">Cargando finanzas...</main>}>
      <BusinessFinance {...props} />
    </Suspense>
  );
}

async function BusinessFinance({ params, searchParams }: BusinessFinanceProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const currentMonth = new Date().toISOString().slice(0, 7);
  const month = parseMonth(firstValue(query.month) ?? currentMonth)
    ? firstValue(query.month) ?? currentMonth
    : currentMonth;
  const period = parseMonth(month);
  if (!period) throw new Error("No se pudo determinar el mes.");

  const supabase = await createClient();
  const { data: business, error: businessError } = await supabase
    .from("workspaces")
    .select("id, name, kind, default_currency")
    .eq("id", id)
    .maybeSingle();
  if (businessError) throw businessError;
  if (!business || business.kind !== "business") notFound();

  const [categoriesResult, transactionsResult, budgetsResult] = await Promise.all([
    supabase
      .from("categories")
      .select("id, name, kind")
      .eq("workspace_id", id)
      .is("personal_account_id", null)
      .order("name", { ascending: true }),
    supabase
      .from("transactions")
      .select("id, direction, amount, currency_code, occurred_on, note, category_id")
      .eq("workspace_id", id)
      .is("personal_account_id", null)
      .eq("status", "active")
      .gte("occurred_on", period.periodStart)
      .lte("occurred_on", period.periodEnd)
      .order("occurred_on", { ascending: false }),
    supabase
      .from("budget_progress")
      .select("*")
      .eq("workspace_id", id)
      .eq("period_start", period.periodStart),
  ]);
  if (categoriesResult.error) throw categoriesResult.error;
  if (transactionsResult.error) throw transactionsResult.error;
  if (budgetsResult.error) throw budgetsResult.error;

  const categories = categoriesResult.data ?? [];
  const transactions = transactionsResult.data ?? [];
  const budgets = budgetsResult.data ?? [];
  const categoryById = new Map(categories.map((category) => [category.id, category]));
  const incomeCategories = categories
    .filter((category) => category.kind === "income")
    .map((category) => ({ id: category.id, label: category.name }));
  const expenseCategories = categories
    .filter((category) => category.kind === "expense")
    .map((category) => ({ id: category.id, label: category.name }));

  const monthLabel = new Intl.DateTimeFormat("es-CO", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${month}-01T00:00:00.000Z`));
  const capitalizedMonth = monthLabel[0].toUpperCase() + monthLabel.slice(1);
  const today = new Date().toISOString().slice(0, 10);

  const formatMoney = (value: number | string) =>
    new Intl.NumberFormat("es-CO", {
      style: "currency",
      currency: business.default_currency,
      maximumFractionDigits: 2,
    }).format(Number(value));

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
            Finanzas · {business.default_currency}
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">{business.name}</h1>
        </header>

        <nav className="basic-subnav" aria-label="Acciones financieras del emprendimiento">
          <Modal buttonLabel="Crear categoría" title="Nueva categoría del negocio">
            <BusinessCategoryForm businessId={id} />
          </Modal>
          <Modal
            buttonLabel="Registrar movimiento"
            title="Nuevo ingreso o gasto"
            buttonClassName="basic-button basic-button-primary"
          >
            <BusinessTransactionForm
              businessId={id}
              incomeCategories={incomeCategories}
              expenseCategories={expenseCategories}
              today={today}
              currency={business.default_currency}
            />
          </Modal>
          <Modal buttonLabel="Definir presupuesto" title="Presupuesto mensual">
            <BusinessBudgetForm
              businessId={id}
              expenseCategories={expenseCategories}
              month={month}
              currency={business.default_currency}
            />
          </Modal>
        </nav>

        <section className="mt-7 rounded-2xl border border-[#e3e9e1] bg-white p-5 sm:p-6">
          <h2 className="text-lg font-semibold">Categorías</h2>
          <div className="mt-5 flex flex-wrap gap-2">
            {categories.map((category) => (
              <span
                key={category.id}
                className="rounded-full bg-[#eff4ef] px-3 py-1.5 text-xs font-medium text-[#477052]"
              >
                {category.name} · {category.kind === "income" ? "Ingreso" : "Gasto"}
              </span>
            ))}
          </div>
        </section>

        <section className="mt-5 rounded-2xl border border-[#e3e9e1] bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#758279]">
                Movimientos
              </p>
              <h2 className="mt-2 text-lg font-semibold">{capitalizedMonth}</h2>
            </div>
            <form action={`/businesses/${id}/finance`} method="get" className="flex items-end gap-2">
              <input
                className="rounded-xl border border-[#dce4da] px-3 py-2 text-sm"
                defaultValue={month}
                name="month"
                type="month"
              />
              <button className="rounded-xl border border-[#cbd9cb] px-3 py-2 text-sm" type="submit">
                Ver
              </button>
            </form>
          </div>
          <div className="mt-6 divide-y divide-[#edf0ec]">
            {transactions.map((transaction) => (
              <article
                key={transaction.id}
                className="flex flex-wrap items-center justify-between gap-3 py-4"
              >
                <div>
                  <p className="text-sm font-medium text-[#405247]">
                    {categoryById.get(transaction.category_id)?.name ?? "Categoría"}
                  </p>
                  <p className="mt-1 text-xs text-[#7a877e]">
                    {transaction.occurred_on}
                    {transaction.note ? ` · ${transaction.note}` : ""}
                  </p>
                </div>
                <p
                  className={`font-semibold ${
                    transaction.direction === "income" ? "text-[#477052]" : "text-[#8a5148]"
                  }`}
                >
                  {transaction.direction === "income" ? "+" : "-"}{formatMoney(transaction.amount)}
                </p>
              </article>
            ))}
            {transactions.length === 0 && (
              <p className="py-5 text-sm text-[#7a877e]">No hay movimientos en este mes.</p>
            )}
          </div>
        </section>

        <section className="mt-5 rounded-2xl border border-[#e3e9e1] bg-white p-5 sm:p-6">
          <h2 className="text-lg font-semibold">Presupuesto mensual</h2>
          <div className="mt-5 space-y-3">
            {budgets.map((budget) => (
              <article
                key={budget.budget_id}
                className="rounded-xl border border-[#edf0ec] p-4"
              >
                <p className="text-sm font-medium text-[#405247]">
                  {categoryById.get(budget.category_id)?.name ?? "Categoría"}
                </p>
                <div className="mt-3 grid grid-cols-3 gap-3 text-sm">
                  <div>
                    <p className="text-xs text-[#7a877e]">Asignado</p>
                    <p className="mt-1 font-semibold">{formatMoney(budget.amount_limit)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-[#7a877e]">Gastado</p>
                    <p className="mt-1 font-semibold">{formatMoney(budget.spent)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-[#7a877e]">Disponible</p>
                    <p className="mt-1 font-semibold">
                      {formatMoney(Math.max(Number(budget.amount_limit) - Number(budget.spent), 0))}
                    </p>
                  </div>
                </div>
              </article>
            ))}
            {budgets.length === 0 && (
              <p className="rounded-xl bg-[#fafbf9] px-4 py-5 text-sm text-[#7a877e]">
                No hay presupuestos en este mes.
              </p>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
