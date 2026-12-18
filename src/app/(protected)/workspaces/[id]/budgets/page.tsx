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
      .limit(20),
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
        <IconArrowLeft size={15} />
        <span>Volver a {workspace.name}</span>
      </Link>

      <header className="planner-page-header">
        <div>
          <p className="planner-eyebrow">Hogar · {workspace.default_currency}</p>
          <h1>Presupuestos y gastos</h1>
          <p>{workspace.name}</p>
        </div>
        <form method="get" className="planner-month-form">
          <input
            aria-label="Seleccionar mes"
            defaultValue={month}
            max="2100-12"
            min="2000-01"
            name="month"
            type="month"
          />
          <button type="submit">Ver mes</button>
        </form>
      </header>

      <nav className="basic-subnav" aria-label="Acciones de presupuestos y gastos">
        <Modal
          buttonLabel="Registrar gasto"
          title="Nuevo gasto del hogar"
          subtitle="Asigna responsable y pagador del gasto."
          buttonClassName="basic-button basic-button-primary"
          icon={<IconPlus size={17} />}
        >
          {categoryOptions.length === 0 || members.length === 0 ? (
            <p className="text-sm">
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
        {categoryPermissionResult.data && (
          <Modal
            buttonLabel="Crear categoría"
            title="Nueva categoría de gasto"
            icon={<IconTag size={17} />}
          >
            <ExpenseCategoryForm
              workspaceId={id}
              rootCategories={rootCategoryOptions}
            />
          </Modal>
        )}
        {budgetPermissionResult.data && (
          <Modal
            buttonLabel="Definir presupuesto"
            title="Presupuesto mensual"
            subtitle={`Límite para ${month}.`}
            icon={<IconChart size={17} />}
          >
            {categoryOptions.length === 0 ? (
              <p className="text-sm">Primero crea al menos una categoría de gasto.</p>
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

      <section className="planner-kpi-grid" aria-label="Resumen de presupuestos">
        <article className="planner-kpi-card balance-kpi">
          <div className="planner-kpi-top">
            <span>Presupuestado</span>
            <span className="planner-kpi-icon">
              <IconWallet size={16} />
            </span>
          </div>
          <strong>{formatCurrency(totalBudgeted, workspace.default_currency)}</strong>
          <small>{budgets.length} categoría(s)</small>
        </article>
        <article className="planner-kpi-card expense-kpi">
          <div className="planner-kpi-top">
            <span>Gastado</span>
            <span className="planner-kpi-icon">
              <IconTrendingDown size={16} />
            </span>
          </div>
          <strong>{formatCurrency(totalSpent, workspace.default_currency)}</strong>
          <small>{globalPercent.toFixed(1)}% utilizado</small>
        </article>
        <article className="planner-kpi-card income-kpi">
          <div className="planner-kpi-top">
            <span>{totalRemaining < 0 ? "Excedido" : "Disponible"}</span>
            <span className="planner-kpi-icon">
              <IconChart size={16} />
            </span>
          </div>
          <strong>
            {formatCurrency(Math.abs(totalRemaining), workspace.default_currency)}
          </strong>
          <small>{totalRemaining < 0 ? "Por encima del límite" : "Margen del mes"}</small>
        </article>
        <article className="planner-kpi-card alert-kpi">
          <div className="planner-kpi-top">
            <span>Gastos registrados</span>
            <span className="planner-kpi-icon">
              <IconTag size={16} />
            </span>
          </div>
          <strong>{expenses.length}</strong>
          <small>Mes {month}</small>
        </article>
      </section>

      <section className="planner-dashboard-grid">
        <article className="planner-card">
          <div className="planner-card-header">
            <div>
              <p className="planner-eyebrow">Avance mensual</p>
              <h2>Presupuestos por categoría</h2>
            </div>
          </div>

          {budgets.length === 0 ? (
            <div className="planner-chart-empty compact">
              <p>
                No hay presupuestos para {month}. Crea categorías y define montos mensuales.
              </p>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {budgets.map((budget) => {
                const spent = toNumber(budget.spent);
                const limit = toNumber(budget.amount_limit);
                const percent = toNumber(budget.percent_used);
                const expected = toNumber(budget.expected_spend_to_date);
                const expectedPct = limit > 0 ? Math.min(100, (expected / limit) * 100) : 0;
                const exceeded = spent > limit;
                const abovePace = spent > expected;

                return (
                  <article
                    key={budget.budget_id}
                    className="rounded-2xl border border-[#ecf0ea] bg-[#f8faf7] p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-[#1b2b21]">
                          {categoryLabel(budget.category_id)}
                        </h3>
                        <p className="mt-0.5 text-xs text-[#66756b]">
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
                        <span className="text-[#66756b]">Gastado</span>
                        <p className="mt-0.5 font-bold">
                          {formatCurrency(spent, budget.currency_code)}
                        </p>
                      </div>
                      <div>
                        <span className="text-[#66756b]">
                          {exceeded ? "Excedido" : "Disponible"}
                        </span>
                        <p
                          className={`mt-0.5 font-bold ${
                            exceeded ? "text-[#b42318]" : "text-[#1f6f54]"
                          }`}
                        >
                          {formatCurrency(
                            exceeded ? budget.exceeded_by : budget.remaining,
                            budget.currency_code,
                          )}
                        </p>
                      </div>
                    </div>
                    <p className="mt-2.5 border-t border-[#e5ebe3] pt-2 text-[11px] text-[#66756b]">
                      Ritmo esperado: {formatCurrency(expected, budget.currency_code)} ·{" "}
                      {abovePace ? "Por encima del ritmo" : "Dentro del ritmo"}
                    </p>
                  </article>
                );
              })}
            </div>
          )}
        </article>

        <article className="planner-card">
          <div className="planner-card-header">
            <div>
              <p className="planner-eyebrow">Distribución</p>
              <h2>Gastos del mes</h2>
            </div>
          </div>
          <DonutChart
            title="Gastos del hogar por categoría"
            centerLabel="Gastado"
            currency={workspace.default_currency}
            segments={donutSegments}
            emptyText="Sin gastos registrados este mes."
          />
        </article>
      </section>

      <section className="planner-card">
        <div className="planner-card-header">
          <div>
            <p className="planner-eyebrow">Historial</p>
            <h2>Gastos de {month}</h2>
          </div>
          <span className="planner-pill neutral">{expenses.length}</span>
        </div>
        {expenses.length === 0 ? (
          <p className="planner-empty">Todavía no hay gastos registrados.</p>
        ) : (
          <div className="divide-y divide-[#ecf0ea]">
            {expenses.map((expense) => (
              <article
                key={expense.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#1b2b21]">
                    {categoryLabel(expense.category_id)}
                  </p>
                  <p className="mt-0.5 text-xs text-[#66756b]">
                    {expense.occurred_on}
                    {expense.note ? ` · ${expense.note}` : ""}
                  </p>
                  <p className="mt-0.5 text-[11.5px] text-[#66756b]">
                    Resp: {memberById.get(expense.responsible_membership_id) || "Sin asignar"}
                    {" · "}Pagó: {memberById.get(expense.paid_by_membership_id) || "Sin asignar"}
                  </p>
                </div>
                <p className="text-sm font-bold tabular-nums text-[#b42318]">
                  -{formatCurrency(expense.amount, expense.currency_code)}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
