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
  if (!match) {
    return false;
  }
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
    <Suspense
      fallback={
        <main className="grid min-h-screen place-items-center bg-[#f4f6f2] text-sm text-[#68776d]">
          Cargando presupuestos...
        </main>
      }
    >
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
  const month = selectedMonth && isValidMonth(selectedMonth) ? selectedMonth : today.slice(0, 7);
  const period = getMonthPeriod(month);

  const supabase = await createClient();
  const { data: workspace, error: workspaceError } = await supabase
    .from("workspaces")
    .select("id, name, kind, default_currency")
    .eq("id", id)
    .maybeSingle();

  if (workspaceError) {
    throw workspaceError;
  }
  if (!workspace || workspace.kind !== "household") {
    notFound();
  }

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
      .limit(12),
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
    if (result.error) {
      throw result.error;
    }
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

  if (profilesError) {
    throw profilesError;
  }

  const profileById = new Map(
    profiles.map((profile) => [profile.id, profile.display_name]),
  );
  const categoryById = new Map(categories.map((category) => [category.id, category]));
  const categoryLabel = (categoryId: string) => {
    const category = categoryById.get(categoryId);
    if (!category) {
      return "Categoría";
    }
    if (!category.parent_category_id) {
      return category.name;
    }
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

  return (
    <main>
      <div>
        <Link
          href={`/workspaces/${id}`}
          className="text-sm font-medium text-[#477052] hover:underline"
        >
          ← Volver al hogar
        </Link>
        <header className="mt-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#758279]">
              Hogar · {workspace.default_currency}
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight">
              Presupuestos y gastos
            </h1>
            <p className="mt-1 text-sm text-[#68776d]">{workspace.name}</p>
          </div>
          <form method="get" className="flex items-end gap-2">
            <label className="block">
              <span className="text-xs font-medium text-[#68776d]">Mes</span>
              <input
                className="mt-1 rounded-xl border border-[#dce4da] bg-white px-3 py-2 text-sm"
                defaultValue={month}
                max="2100-12"
                min="2000-01"
                name="month"
                type="month"
              />
            </label>
            <button
              className="rounded-xl border border-[#cbd9cb] px-4 py-2 text-sm font-semibold text-[#214b37] hover:bg-[#eff4ef]"
              type="submit"
            >
              Ver
            </button>
          </form>
        </header>

        <nav className="basic-subnav" aria-label="Acciones de presupuestos y gastos">
          {categoryPermissionResult.data && (
            <Modal buttonLabel="Crear categoría" title="Nueva categoría de gasto">
              <ExpenseCategoryForm
                workspaceId={id}
                rootCategories={rootCategoryOptions}
              />
            </Modal>
          )}
          {budgetPermissionResult.data && (
            <Modal buttonLabel="Definir presupuesto" title="Presupuesto mensual">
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
          <Modal
            buttonLabel="Registrar gasto"
            title="Nuevo gasto del hogar"
            buttonClassName="basic-button basic-button-primary"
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
        </nav>

        <section className="mt-7">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#758279]">
                Avance mensual
              </p>
              <h2 className="mt-1 text-xl font-semibold">Por categoría</h2>
            </div>
            <p className="text-xs text-[#7a877e]">
              El ritmo esperado se calcula proporcionalmente por días del mes.
            </p>
          </div>

          {budgets.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-dashed border-[#d9e2d8] bg-white px-5 py-8 text-center">
              <p className="text-sm font-medium text-[#405247]">
                No hay presupuestos para {month}
              </p>
              <p className="mt-2 text-xs text-[#7a877e]">
                Crea categorías de gasto y define un monto mensual para comenzar.
              </p>
            </div>
          ) : (
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {budgets.map((budget) => {
                const spent = toNumber(budget.spent);
                const limit = toNumber(budget.amount_limit);
                const percent = toNumber(budget.percent_used);
                const expected = toNumber(budget.expected_spend_to_date);
                const exceeded = spent > limit;
                const abovePace = spent > expected;
                const barWidth = Math.min(100, Math.max(0, percent));
                const progressColor = exceeded
                  ? "bg-red-500"
                  : abovePace
                    ? "bg-amber-500"
                    : "bg-[#4b8a5d]";

                return (
                  <article
                    key={budget.budget_id}
                    className="rounded-2xl border border-[#e3e9e1] bg-white p-5 shadow-[0_8px_24px_rgba(27,43,33,0.035)]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-semibold">{categoryLabel(budget.category_id)}</h3>
                        <p className="mt-1 text-xs text-[#7a877e]">
                          Presupuesto {formatCurrency(limit, budget.currency_code)}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                          exceeded
                            ? "bg-red-50 text-red-700"
                            : abovePace
                              ? "bg-amber-50 text-amber-800"
                              : "bg-[#eff4ef] text-[#477052]"
                        }`}
                      >
                        {percent.toFixed(1)}%
                      </span>
                    </div>
                    <div
                      className="mt-4 h-2.5 overflow-hidden rounded-full bg-[#edf0ec]"
                      role="progressbar"
                      aria-label={`Avance de ${categoryLabel(budget.category_id)}`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.min(100, Math.max(0, percent))}
                      aria-valuetext={`${percent.toFixed(1)} por ciento`}
                    >
                      <div
                        className={`h-full rounded-full transition-all ${progressColor}`}
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                      <div>
                        <p className="text-xs text-[#7a877e]">Gastado</p>
                        <p className="mt-1 font-semibold">
                          {formatCurrency(spent, budget.currency_code)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-[#7a877e]">
                          {exceeded ? "Excedido" : "Disponible"}
                        </p>
                        <p className={`mt-1 font-semibold ${exceeded ? "text-red-700" : ""}`}>
                          {formatCurrency(
                            exceeded ? budget.exceeded_by : budget.remaining,
                            budget.currency_code,
                          )}
                        </p>
                      </div>
                      <div className="col-span-2 border-t border-[#edf0ec] pt-3">
                        <p className="text-xs text-[#7a877e]">Gasto esperado a esta fecha</p>
                        <p className="mt-1 font-medium">
                          {formatCurrency(expected, budget.currency_code)}
                          <span className="ml-2 text-xs font-normal text-[#7a877e]">
                            {abovePace ? "Vas por encima del ritmo" : "Vas dentro del ritmo"}
                          </span>
                        </p>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {categoryPermissionResult.data && (
          <section className="mt-5 rounded-2xl border border-[#e3e9e1] bg-white p-5 sm:p-6">
            <h2 className="text-lg font-semibold">Categorías de gasto</h2>
            {categories.length > 0 && (
              <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                {categories.map((category) => (
                  <li
                    key={category.id}
                    className="rounded-xl bg-[#f7f9f6] px-3.5 py-2.5 text-sm text-[#405247]"
                  >
                    {categoryLabel(category.id)}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        <section className="mt-5 rounded-2xl border border-[#e3e9e1] bg-white p-5 sm:p-6">
          <h2 className="text-lg font-semibold">Gastos de {month}</h2>
          {expenses.length === 0 ? (
            <p className="mt-4 text-sm text-[#7a877e]">Todavía no hay gastos registrados.</p>
          ) : (
            <div className="mt-4 divide-y divide-[#edf0ec]">
              {expenses.map((expense) => (
                <article
                  key={expense.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div>
                    <p className="text-sm font-medium text-[#405247]">
                      {categoryLabel(expense.category_id)}
                    </p>
                    <p className="mt-1 text-xs text-[#7a877e]">
                      {expense.occurred_on}
                      {expense.note ? ` · ${expense.note}` : ""}
                    </p>
                    <p className="mt-1 text-xs text-[#7a877e]">
                      Responsable:{" "}
                      {memberById.get(expense.responsible_membership_id) || "Sin asignar"}
                      {" · "}Pagó:{" "}
                      {memberById.get(expense.paid_by_membership_id) || "Sin asignar"}
                    </p>
                  </div>
                  <p className="text-sm font-semibold">
                    {formatCurrency(expense.amount, expense.currency_code)}
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
