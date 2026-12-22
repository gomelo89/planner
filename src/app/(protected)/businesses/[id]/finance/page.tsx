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
import { DonutChart, ProgressMeter } from "@/components/charts";
import {
  IconArrowLeft,
  IconChart,
  IconPlus,
  IconSwap,
  IconTag,
  IconTrendingDown,
  IconTrendingUp,
} from "@/components/icons";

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
    <Suspense fallback={<div className="planner-loading">Cargando finanzas...</div>}>
      <BusinessFinance {...props} />
    </Suspense>
  );
}

async function BusinessFinance({ params, searchParams }: BusinessFinanceProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const currentMonth = new Date().toISOString().slice(0, 7);
  const requested = firstValue(query.month);
  const month = parseMonth(requested ?? currentMonth) ? requested ?? currentMonth : currentMonth;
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

  const totalIncome = transactions
    .filter((tx) => tx.direction === "income")
    .reduce((sum, tx) => sum + Number(tx.amount), 0);
  const totalExpense = transactions
    .filter((tx) => tx.direction === "expense")
    .reduce((sum, tx) => sum + Number(tx.amount), 0);
  const net = totalIncome - totalExpense;

  const expenseMap = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.direction !== "expense") continue;
    const label = categoryById.get(tx.category_id)?.name ?? "Categoría";
    expenseMap.set(label, (expenseMap.get(label) ?? 0) + Number(tx.amount));
  }
  const donutSegments = [...expenseMap.entries()].map(([label, value]) => ({
    label,
    value,
  }));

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
    <div>
      <Link href={`/businesses/${id}`} className="planner-back-link">
        <IconArrowLeft size={15} />
        <span>Volver a {business.name}</span>
      </Link>

      <header className="planner-page-header">
        <div>
          <p className="planner-eyebrow">
            Finanzas · {business.default_currency} · {capitalizedMonth}
          </p>
          <h1>{business.name}</h1>
        </div>
        <form action={`/businesses/${id}/finance`} method="get" className="planner-month-form">
          <input
            aria-label="Seleccionar mes"
            defaultValue={month}
            name="month"
            type="month"
          />
          <button type="submit">Ver mes</button>
        </form>
      </header>

      <nav className="basic-subnav" aria-label="Acciones financieras del emprendimiento">
        <Modal
          buttonLabel="Registrar movimiento"
          title="Nuevo ingreso o gasto"
          buttonClassName="basic-button basic-button-primary"
          icon={<IconPlus size={17} />}
        >
          <BusinessTransactionForm
            businessId={id}
            incomeCategories={incomeCategories}
            expenseCategories={expenseCategories}
            today={today}
            currency={business.default_currency}
          />
        </Modal>
        <Modal
          buttonLabel="Crear categoría"
          title="Nueva categoría del negocio"
          icon={<IconTag size={17} />}
        >
          <BusinessCategoryForm businessId={id} />
        </Modal>
        <Modal
          buttonLabel="Definir presupuesto"
          title="Presupuesto mensual"
          icon={<IconChart size={17} />}
        >
          <BusinessBudgetForm
            businessId={id}
            expenseCategories={expenseCategories}
            month={month}
            currency={business.default_currency}
          />
        </Modal>
        <Link href={`/businesses/${id}/capital`} className="basic-secondary-button">
          <IconSwap size={16} />
          <span>Capital</span>
        </Link>
      </nav>

      <section className="planner-kpi-grid">
        <article className="planner-kpi-card income-kpi">
          <div className="planner-kpi-top">
            <span>Ingresos</span>
            <span className="planner-kpi-icon">
              <IconTrendingUp size={16} />
            </span>
          </div>
          <strong>{formatMoney(totalIncome)}</strong>
          <small>{capitalizedMonth}</small>
        </article>
        <article className="planner-kpi-card expense-kpi">
          <div className="planner-kpi-top">
            <span>Gastos</span>
            <span className="planner-kpi-icon">
              <IconTrendingDown size={16} />
            </span>
          </div>
          <strong>{formatMoney(totalExpense)}</strong>
          <small>{capitalizedMonth}</small>
        </article>
        <article className="planner-kpi-card balance-kpi">
          <div className="planner-kpi-top">
            <span>Resultado</span>
            <span className="planner-kpi-icon">
              <IconChart size={16} />
            </span>
          </div>
          <strong>{formatMoney(net)}</strong>
          <small>{net >= 0 ? "Utilidad del mes" : "Pérdida del mes"}</small>
        </article>
        <article className="planner-kpi-card alert-kpi">
          <div className="planner-kpi-top">
            <span>Movimientos</span>
            <span className="planner-kpi-icon">
              <IconTag size={16} />
            </span>
          </div>
          <strong>{transactions.length}</strong>
          <small>{categories.length} categoría(s)</small>
        </article>
      </section>

      <section className="planner-dashboard-grid equal">
        <article className="planner-card">
          <div className="planner-card-header">
            <div>
              <p className="planner-eyebrow">Gastos</p>
              <h2>Distribución por categoría</h2>
            </div>
          </div>
          <DonutChart
            title="Gastos del negocio por categoría"
            centerLabel="Gastado"
            currency={business.default_currency}
            segments={donutSegments}
            emptyText="Sin gastos registrados en este mes."
          />
        </article>

        <article className="planner-card">
          <div className="planner-card-header">
            <div>
              <p className="planner-eyebrow">Control</p>
              <h2>Presupuesto mensual</h2>
            </div>
          </div>
          <div className="space-y-3">
            {budgets.map((budget) => {
              const spent = Number(budget.spent);
              const limit = Number(budget.amount_limit);
              const pct = limit > 0 ? (spent / limit) * 100 : 0;
              const exceeded = spent > limit;

              return (
                <article
                  key={budget.budget_id}
                  className="rounded-2xl border border-[#ecf0ea] bg-[#f8faf7] p-4"
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <p className="text-sm font-bold text-[#1b2b21]">
                      {categoryById.get(budget.category_id)?.name ?? "Categoría"}
                    </p>
                    <span className={`planner-pill ${exceeded ? "danger" : pct >= 80 ? "warn" : ""}`}>
                      {Math.round(pct)}%
                    </span>
                  </div>
                  <ProgressMeter
                    label="Avance de presupuesto"
                    percent={pct}
                    exceeded={exceeded}
                    abovePace={pct >= 80}
                  />
                  <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <span className="text-[#66756b]">Asignado</span>
                      <p className="mt-0.5 font-bold">{formatMoney(limit)}</p>
                    </div>
                    <div>
                      <span className="text-[#66756b]">Gastado</span>
                      <p className="mt-0.5 font-bold">{formatMoney(spent)}</p>
                    </div>
                    <div>
                      <span className="text-[#66756b]">Disponible</span>
                      <p className="mt-0.5 font-bold">
                        {formatMoney(Math.max(limit - spent, 0))}
                      </p>
                    </div>
                  </div>
                </article>
              );
            })}
            {budgets.length === 0 && (
              <p className="planner-empty rounded-xl border border-dashed border-[#dfe6dc] p-5">
                No hay presupuestos en este mes.
              </p>
            )}
          </div>
        </article>
      </section>

      <section className="planner-card">
        <div className="planner-card-header">
          <div>
            <p className="planner-eyebrow">Movimientos</p>
            <h2>{capitalizedMonth}</h2>
          </div>
        </div>
        <div className="divide-y divide-[#ecf0ea]">
          {transactions.map((transaction) => (
            <article
              key={transaction.id}
              className="flex items-center justify-between gap-3 py-3"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#1b2b21]">
                  {categoryById.get(transaction.category_id)?.name ?? "Categoría"}
                </p>
                <p className="mt-0.5 truncate text-xs text-[#66756b]">
                  {transaction.occurred_on}
                  {transaction.note ? ` · ${transaction.note}` : ""}
                </p>
              </div>
              <p
                className={`shrink-0 text-sm font-bold tabular-nums ${
                  transaction.direction === "income" ? "text-[#1f6f54]" : "text-[#b42318]"
                }`}
              >
                {transaction.direction === "income" ? "+" : "-"}
                {formatMoney(transaction.amount)}
              </p>
            </article>
          ))}
          {transactions.length === 0 && (
            <p className="planner-empty py-4">No hay movimientos en este mes.</p>
          )}
        </div>
      </section>

      {categories.length > 0 && (
        <section className="planner-card mt-4">
          <div className="planner-card-header">
            <div>
              <p className="planner-eyebrow">Categorías</p>
              <h2>Clasificación del negocio</h2>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {categories.map((category) => (
              <span
                key={category.id}
                className={`planner-pill ${category.kind === "income" ? "" : "neutral"}`}
              >
                {category.name} · {category.kind === "income" ? "Ingreso" : "Gasto"}
              </span>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
