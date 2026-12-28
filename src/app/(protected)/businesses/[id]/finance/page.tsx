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
import { ViewTabs } from "@/components/view-tabs";
import { EmptyState } from "@/components/form-controls";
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
        <IconArrowLeft size={14} />
        <span>Volver a {business.name}</span>
      </Link>

      <header className="planner-page-header">
        <div>
          <p className="planner-eyebrow">
            {business.default_currency} · {capitalizedMonth}
          </p>
          <h1>{business.name}</h1>
        </div>
        <div className="planner-action-row">
          <form action={`/businesses/${id}/finance`} method="get" className="planner-month-form">
            <input aria-label="Seleccionar mes" defaultValue={month} name="month" type="month" />
            <button type="submit">Ir</button>
          </form>
          <Modal
            buttonLabel="Movimiento"
            title="Nuevo movimiento"
            subtitle="Registra un ingreso o gasto del negocio."
            buttonClassName="basic-button basic-button-primary"
            icon={<IconPlus size={16} />}
            size="sm"
          >
            <BusinessTransactionForm
              businessId={id}
              incomeCategories={incomeCategories}
              expenseCategories={expenseCategories}
              today={today}
              currency={business.default_currency}
            />
          </Modal>
        </div>
      </header>

      <nav className="basic-subnav" aria-label="Acciones financieras">
        <Modal
          buttonLabel="Categoría"
          title="Nueva categoría"
          buttonClassName="basic-button basic-button-sm"
          icon={<IconTag size={14} />}
          size="sm"
        >
          <BusinessCategoryForm businessId={id} />
        </Modal>
        <Modal
          buttonLabel="Presupuesto"
          title="Presupuesto mensual"
          buttonClassName="basic-button basic-button-sm"
          icon={<IconChart size={14} />}
          size="sm"
        >
          <BusinessBudgetForm
            businessId={id}
            expenseCategories={expenseCategories}
            month={month}
            currency={business.default_currency}
          />
        </Modal>
        <Link href={`/businesses/${id}/capital`} className="basic-button basic-button-sm">
          <IconSwap size={14} />
          <span>Capital</span>
        </Link>
      </nav>

      <section className="planner-kpi-grid">
        <article className="planner-kpi-card income-kpi">
          <div className="planner-kpi-top">
            <span>Ingresos</span>
            <span className="planner-kpi-icon">
              <IconTrendingUp size={14} />
            </span>
          </div>
          <strong>{formatMoney(totalIncome)}</strong>
          <small>{capitalizedMonth}</small>
        </article>
        <article className="planner-kpi-card expense-kpi">
          <div className="planner-kpi-top">
            <span>Gastos</span>
            <span className="planner-kpi-icon">
              <IconTrendingDown size={14} />
            </span>
          </div>
          <strong>{formatMoney(totalExpense)}</strong>
          <small>{capitalizedMonth}</small>
        </article>
        <article className="planner-kpi-card balance-kpi">
          <div className="planner-kpi-top">
            <span>Resultado</span>
            <span className="planner-kpi-icon">
              <IconChart size={14} />
            </span>
          </div>
          <strong>{formatMoney(net)}</strong>
          <small>{net >= 0 ? "Utilidad" : "Pérdida"}</small>
        </article>
        <article className="planner-kpi-card alert-kpi">
          <div className="planner-kpi-top">
            <span>Movimientos</span>
            <span className="planner-kpi-icon">
              <IconTag size={14} />
            </span>
          </div>
          <strong>{transactions.length}</strong>
          <small>{categories.length} cat.</small>
        </article>
      </section>

      <ViewTabs
        ariaLabel="Secciones financieras del negocio"
        tabs={[
          {
            id: "movements",
            label: "Movimientos",
            count: transactions.length,
            content:
              transactions.length > 0 ? (
                <section className="planner-card planner-card-flush">
                  <div className="p-list">
                    {transactions.map((transaction) => (
                      <article key={transaction.id} className="p-list-row">
                        <div className="p-list-main">
                          <p className="p-list-title">
                            {categoryById.get(transaction.category_id)?.name ?? "Categoría"}
                          </p>
                          <p className="p-list-meta">
                            {transaction.occurred_on}
                            {transaction.note ? ` · ${transaction.note}` : ""}
                          </p>
                        </div>
                        <p
                          className={
                            transaction.direction === "income" ? "p-amount-in" : "p-amount-out"
                          }
                        >
                          {transaction.direction === "income" ? "+" : "-"}
                          {formatMoney(transaction.amount)}
                        </p>
                      </article>
                    ))}
                  </div>
                </section>
              ) : (
                <EmptyState
                  icon={<IconSwap size={18} />}
                  title="Sin movimientos"
                  description="Registra el primer ingreso o gasto del mes."
                />
              ),
          },
          {
            id: "budgets",
            label: "Presupuestos",
            count: budgets.length,
            content:
              budgets.length > 0 ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {budgets.map((budget) => {
                    const spent = Number(budget.spent);
                    const limit = Number(budget.amount_limit);
                    const pct = limit > 0 ? (spent / limit) * 100 : 0;
                    const exceeded = spent > limit;

                    return (
                      <article key={budget.budget_id} className="planner-card">
                        <div className="mb-3 flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold">
                            {categoryById.get(budget.category_id)?.name ?? "Categoría"}
                          </p>
                          <span
                            className={`planner-pill ${
                              exceeded ? "danger" : pct >= 80 ? "warn" : ""
                            }`}
                          >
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
                            <span style={{ color: "var(--muted)" }}>Límite</span>
                            <p className="mt-0.5 font-semibold tabular-nums">{formatMoney(limit)}</p>
                          </div>
                          <div>
                            <span style={{ color: "var(--muted)" }}>Gastado</span>
                            <p className="mt-0.5 font-semibold tabular-nums">{formatMoney(spent)}</p>
                          </div>
                          <div>
                            <span style={{ color: "var(--muted)" }}>Libre</span>
                            <p className="mt-0.5 font-semibold tabular-nums">
                              {formatMoney(Math.max(limit - spent, 0))}
                            </p>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <EmptyState
                  icon={<IconChart size={18} />}
                  title="Sin presupuestos"
                  description="Define límites mensuales para tus categorías."
                />
              ),
          },
          {
            id: "chart",
            label: "Gráfico",
            content: (
              <section className="planner-card">
                <div className="planner-card-header">
                  <h2>Distribución de gastos</h2>
                </div>
                <DonutChart
                  title="Gastos del negocio por categoría"
                  centerLabel="Gastado"
                  currency={business.default_currency}
                  segments={donutSegments}
                  emptyText="Sin gastos registrados en este mes."
                />
              </section>
            ),
          },
          {
            id: "categories",
            label: "Categorías",
            count: categories.length,
            content:
              categories.length > 0 ? (
                <section className="planner-card">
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
              ) : (
                <EmptyState
                  icon={<IconTag size={18} />}
                  title="Sin categorías"
                  description="Crea categorías para organizar tus movimientos."
                />
              ),
          },
        ]}
      />
    </div>
  );
}
