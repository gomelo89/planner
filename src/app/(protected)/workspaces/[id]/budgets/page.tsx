import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import {
  ExpenseCategoryForm,
  HouseholdExpenseForm,
  MonthlyBudgetForm,
} from "./budget-forms";
import { Modal } from "@/components/modal";
import { ViewTabs } from "@/components/view-tabs";
import { EmptyState } from "@/components/form-controls";
import { DonutChart, ProgressMeter } from "@/components/charts";
import {
  IconArrowLeft,
  IconChart,
  IconPlus,
  IconTag,
  IconTrendingDown,
  IconWallet,
} from "@/components/icons";

type BudgetPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ month?: string | string[] }>;
};

function getBogotaToday() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function isValidMonth(value: string) {
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  return year >= 2000 && year <= 2100 && month >= 1 && month <= 12;
}

function getMonthPeriod(month: string) {
  const [yearText, monthText] = month.split("-");
  const lastDay = new Date(Number(yearText), Number(monthText), 0).getDate();
  return {
    start: `${month}-01`,
    end: `${month}-${String(lastDay).padStart(2, "0")}`,
  };
}

function formatCurrency(value: unknown, currency: string) {
  const amount = typeof value === "number" ? value : Number(value ?? 0);
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0);
}

function toNumber(value: unknown) {
  const number = typeof value === "number" ? value : Number(value ?? 0);
  return Number.isFinite(number) ? number : 0;
}

export default function HouseholdBudgetPage({ params, searchParams }: BudgetPageProps) {
  return (
    <Suspense fallback={<div className="planner-loading">Cargando presupuestos...</div>}>
      <HouseholdBudgetContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function HouseholdBudgetContent({ params, searchParams }: BudgetPageProps) {
  const [{ id }, paramsFromUrl] = await Promise.all([params, searchParams]);
  const today = getBogotaToday();
  const selectedMonth = Array.isArray(paramsFromUrl.month)
    ? paramsFromUrl.month[0]
    : paramsFromUrl.month;
  const month =
    selectedMonth && isValidMonth(selectedMonth) ? selectedMonth : today.slice(0, 7);
  const period = getMonthPeriod(month);

  const supabase = await createClient();
  const { data: workspace, error: workspaceError } = await supabase
    .from("workspaces")
    .select("id, name, kind, default_currency")
    .eq("id", id)
    .maybeSingle();

  if (workspaceError) throw workspaceError;
  if (!workspace || workspace.kind !== "household") notFound();

  const [
    categoriesResult,
    membershipsResult,
    budgetsResult,
    expensesResult,
    budgetPermissionResult,
    categoryPermissionResult,
  ] = await Promise.all([
    supabase
      .from("categories")
      .select("id, name, parent_category_id")
      .eq("workspace_id", id)
      .eq("kind", "expense")
      .order("name"),
    supabase
      .from("workspace_memberships")
      .select("id, user_id")
      .eq("workspace_id", id)
      .eq("status", "active")
      .order("created_at"),
    supabase
      .from("budget_progress")
      .select(
        "budget_id, category_id, amount_limit, currency_code, period_start, period_end, spent, remaining, exceeded_by, percent_used, expected_spend_to_date",
      )
      .eq("workspace_id", id)
      .eq("period_start", period.start)
      .order("category_id"),
    supabase
      .from("transactions")
      .select(
        "id, category_id, amount, currency_code, occurred_on, note, responsible_membership_id, paid_by_membership_id",
      )
      .eq("workspace_id", id)
      .eq("direction", "expense")
      .eq("status", "active")
      .gte("occurred_on", period.start)
      .lte("occurred_on", period.end)
      .order("occurred_on", { ascending: false })
      .limit(50),
    supabase.rpc("has_workspace_permission", {
      p_workspace_id: id,
      p_permission_code: "budgets:manage",
    }),
    supabase.rpc("has_workspace_permission", {
      p_workspace_id: id,
      p_permission_code: "categories:manage",
    }),
  ]);

  for (const result of [
    categoriesResult,
    membershipsResult,
    budgetsResult,
    expensesResult,
    budgetPermissionResult,
    categoryPermissionResult,
  ]) {
    if (result.error) throw result.error;
  }

  const categories = categoriesResult.data ?? [];
  const memberships = membershipsResult.data ?? [];
  const budgets = budgetsResult.data ?? [];
  const expenses = expensesResult.data ?? [];
  const userIds = [...new Set(memberships.map((membership) => membership.user_id))];
  const { data: profiles, error: profilesError } =
    userIds.length > 0
      ? await supabase.from("profiles").select("id, display_name").in("id", userIds)
      : { data: [], error: null };
  if (profilesError) throw profilesError;

  const profileById = new Map(profiles.map((profile) => [profile.id, profile.display_name]));
  const categoryById = new Map(categories.map((category) => [category.id, category]));
  const categoryLabel = (categoryId: string) => {
    const category = categoryById.get(categoryId);
    if (!category) return "Categoría";
    if (!category.parent_category_id) return category.name;
    const parent = categoryById.get(category.parent_category_id);
    return parent ? `${parent.name} / ${category.name}` : category.name;
  };
  const categoryOptions = categories.map((category) => ({
    id: category.id,
    label: categoryLabel(category.id),
  }));
  const rootCategoryOptions = categories
    .filter((category) => !category.parent_category_id)
    .map((category) => ({ id: category.id, label: category.name }));
  const members = memberships.map((membership) => ({
    id: membership.id,
    label: profileById.get(membership.user_id) || "Cuenta invitada",
  }));
  const memberById = new Map(members.map((member) => [member.id, member.label]));

  const totalBudgeted = budgets.reduce((sum, b) => sum + toNumber(b.amount_limit), 0);
  const totalSpent = budgets.reduce((sum, b) => sum + toNumber(b.spent), 0);
  const totalRemaining = totalBudgeted - totalSpent;
  const globalPercent = totalBudgeted > 0 ? (totalSpent / totalBudgeted) * 100 : 0;

  const expenseChartMap = new Map<string, number>();
  for (const expense of expenses) {
    const label = categoryLabel(expense.category_id);
    expenseChartMap.set(label, (expenseChartMap.get(label) ?? 0) + toNumber(expense.amount));
  }
  const donutSegments = [...expenseChartMap.entries()].map(([label, value]) => ({
    label,
    value,
  }));

  return (
    <div>
      <Link href={`/workspaces/${id}`} className="planner-back-link">
        <IconArrowLeft size={14} />
        <span>Volver a {workspace.name}</span>
      </Link>

      <header className="planner-page-header">
        <div>
          <p className="planner-eyebrow">
            {workspace.name} · {workspace.default_currency}
          </p>
          <h1>Presupuestos</h1>
        </div>
        <div className="planner-action-row">
          <form method="get" className="planner-month-form">
            <input
              aria-label="Seleccionar mes"
              defaultValue={month}
              max="2100-12"
              min="2000-01"
              name="month"
              type="month"
            />
            <button type="submit">Ir</button>
          </form>
          <Modal
            buttonLabel="Gasto"
            title="Nuevo gasto del hogar"
            subtitle="Asigna responsable y quién realizó el pago."
            buttonClassName="basic-button basic-button-primary"
            icon={<IconPlus size={16} />}
            size="sm"
          >
            {categoryOptions.length === 0 || members.length === 0 ? (
              <p className="p-note warn">
                Se necesitan categorías y miembros activos para registrar un gasto.
              </p>
            ) : (
              <HouseholdExpenseForm
                workspaceId={id}
                categories={categoryOptions}
                members={members}
                today={today}
                currencyCode={workspace.default_currency}
              />
            )}
          </Modal>
        </div>
      </header>

      {(categoryPermissionResult.data || budgetPermissionResult.data) && (
        <nav className="basic-subnav" aria-label="Configurar presupuestos">
          {categoryPermissionResult.data && (
            <Modal
              buttonLabel="Categoría"
              title="Nueva categoría de gasto"
              buttonClassName="basic-button basic-button-sm"
              icon={<IconTag size={14} />}
              size="sm"
            >
              <ExpenseCategoryForm workspaceId={id} rootCategories={rootCategoryOptions} />
            </Modal>
          )}
          {budgetPermissionResult.data && (
            <Modal
              buttonLabel="Definir presupuesto"
              title="Presupuesto mensual"
              subtitle={`Límite para ${month}.`}
              buttonClassName="basic-button basic-button-sm"
              icon={<IconChart size={14} />}
              size="sm"
            >
              {categoryOptions.length === 0 ? (
                <p className="p-note warn">Primero crea al menos una categoría de gasto.</p>
              ) : (
                <MonthlyBudgetForm
                  workspaceId={id}
                  categories={categoryOptions}
                  month={month}
                  currencyCode={workspace.default_currency}
                />
              )}
            </Modal>
          )}
        </nav>
      )}

      <section className="planner-kpi-grid" aria-label="Resumen de presupuestos">
        <article className="planner-kpi-card balance-kpi">
          <div className="planner-kpi-top">
            <span>Presupuestado</span>
            <span className="planner-kpi-icon">
              <IconWallet size={14} />
            </span>
          </div>
          <strong>{formatCurrency(totalBudgeted, workspace.default_currency)}</strong>
          <small>{budgets.length} categoría(s)</small>
        </article>
        <article className="planner-kpi-card expense-kpi">
          <div className="planner-kpi-top">
            <span>Gastado</span>
            <span className="planner-kpi-icon">
              <IconTrendingDown size={14} />
            </span>
          </div>
          <strong>{formatCurrency(totalSpent, workspace.default_currency)}</strong>
          <small>{globalPercent.toFixed(0)}% usado</small>
        </article>
        <article className="planner-kpi-card income-kpi">
          <div className="planner-kpi-top">
            <span>{totalRemaining < 0 ? "Excedido" : "Disponible"}</span>
            <span className="planner-kpi-icon">
              <IconChart size={14} />
            </span>
          </div>
          <strong>{formatCurrency(Math.abs(totalRemaining), workspace.default_currency)}</strong>
          <small>{totalRemaining < 0 ? "Sobre el límite" : "Margen libre"}</small>
        </article>
        <article className="planner-kpi-card alert-kpi">
          <div className="planner-kpi-top">
            <span>Registros</span>
            <span className="planner-kpi-icon">
              <IconTag size={14} />
            </span>
          </div>
          <strong>{expenses.length}</strong>
          <small>{month}</small>
        </article>
      </section>

      <ViewTabs
        ariaLabel="Secciones de presupuestos"
        tabs={[
          {
            id: "budgets",
            label: "Presupuestos",
            count: budgets.length,
            content:
              budgets.length > 0 ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {budgets.map((budget) => {
                    const spent = toNumber(budget.spent);
                    const limit = toNumber(budget.amount_limit);
                    const percent = toNumber(budget.percent_used);
                    const expected = toNumber(budget.expected_spend_to_date);
                    const expectedPct = limit > 0 ? Math.min(100, (expected / limit) * 100) : 0;
                    const exceeded = spent > limit;
                    const abovePace = spent > expected;

                    return (
                      <article key={budget.budget_id} className="planner-card">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-semibold">
                              {categoryLabel(budget.category_id)}
                            </h3>
                            <p className="p-hint">
                              Límite {formatCurrency(limit, budget.currency_code)}
                            </p>
                          </div>
                          <span
                            className={`planner-pill ${
                              exceeded ? "danger" : abovePace ? "warn" : ""
                            }`}
                          >
                            {percent.toFixed(0)}%
                          </span>
                        </div>
                        <div className="mt-3">
                          <ProgressMeter
                            label={`Avance de ${categoryLabel(budget.category_id)}`}
                            percent={percent}
                            expectedPercent={expectedPct}
                            exceeded={exceeded}
                            abovePace={abovePace}
                          />
                        </div>
                        <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                          <div>
                            <span style={{ color: "var(--muted)" }}>Gastado</span>
                            <p className="mt-0.5 font-semibold tabular-nums">
                              {formatCurrency(spent, budget.currency_code)}
                            </p>
                          </div>
                          <div>
                            <span style={{ color: "var(--muted)" }}>
                              {exceeded ? "Excedido" : "Libre"}
                            </span>
                            <p
                              className="mt-0.5 font-semibold tabular-nums"
                              style={{ color: exceeded ? "var(--danger)" : "var(--success)" }}
                            >
                              {formatCurrency(
                                exceeded ? budget.exceeded_by : budget.remaining,
                                budget.currency_code,
                              )}
                            </p>
                          </div>
                        </div>
                        <p className="p-hint mt-2">
                          Ritmo esperado: {formatCurrency(expected, budget.currency_code)}
                        </p>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <EmptyState
                  icon={<IconChart size={18} />}
                  title="Sin presupuestos"
                  description={`Define montos mensuales para ${month} desde el botón superior.`}
                />
              ),
          },
          {
            id: "expenses",
            label: "Gastos",
            count: expenses.length,
            content:
              expenses.length > 0 ? (
                <section className="planner-card planner-card-flush">
                  <div className="p-list">
                    {expenses.map((expense) => (
                      <article key={expense.id} className="p-list-row">
                        <div className="p-list-main">
                          <p className="p-list-title">{categoryLabel(expense.category_id)}</p>
                          <p className="p-list-meta">
                            {expense.occurred_on}
                            {expense.note ? ` · ${expense.note}` : ""} · Resp:{" "}
                            {memberById.get(expense.responsible_membership_id) || "—"} · Pagó:{" "}
                            {memberById.get(expense.paid_by_membership_id) || "—"}
                          </p>
                        </div>
                        <p className="p-amount-out">
                          -{formatCurrency(expense.amount, expense.currency_code)}
                        </p>
                      </article>
                    ))}
                  </div>
                </section>
              ) : (
                <EmptyState
                  icon={<IconTrendingDown size={18} />}
                  title="Sin gastos"
                  description="Todavía no hay gastos registrados en este mes."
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
                  title="Gastos del hogar por categoría"
                  centerLabel="Gastado"
                  currency={workspace.default_currency}
                  segments={donutSegments}
                  emptyText="Sin gastos registrados este mes."
                />
              </section>
            ),
          },
        ]}
      />
    </div>
  );
}
