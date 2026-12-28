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
import { ViewTabs } from "@/components/view-tabs";
import { EmptyState } from "@/components/form-controls";
import { DonutChart, ProgressMeter } from "@/components/charts";
import {
  IconChart,
  IconPlus,
  IconSwap,
  IconTag,
  IconTrendingDown,
  IconTrendingUp,
  IconWallet,
} from "@/components/icons";

type PersonalFinancePageProps = {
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

function formatMoney(value: number | string, currency: string) {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(Number(value));
}

export default function PersonalFinancePage({ searchParams }: PersonalFinancePageProps) {
  return (
    <Suspense fallback={<div className="planner-loading">Cargando finanzas...</div>}>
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

  if (accountError) throw accountError;
  if (!account) throw new Error("No se encontró la cuenta personal.");

  const currentMonth = new Date().toISOString().slice(0, 7);
  const requestedMonth = firstValue(query.month);
  const period = parseMonth(requestedMonth ?? currentMonth);
  const month = period ? requestedMonth ?? currentMonth : currentMonth;
  const safePeriod = parseMonth(month);
  if (!safePeriod) throw new Error("No se pudo determinar el mes financiero.");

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
    if (result.error) throw result.error;
  }

  const financialAccounts = financialAccountsResult.data ?? [];
  const categories = categoriesResult.data ?? [];
  const transactions = transactionsResult.data ?? [];
  const balanceTransactions = balanceTransactionsResult.data ?? [];
  const budgets = budgetsResult.data ?? [];

  const categoryById = new Map(categories.map((category) => [category.id, category]));
  const accountById = new Map(
    financialAccounts.map((financialAccount) => [financialAccount.id, financialAccount]),
  );

  const expenseCategories = categories
    .filter((category) => category.kind === "expense")
    .map((category) => ({ id: category.id, label: category.name }));
  const incomeCategories = categories
    .filter((category) => category.kind === "income")
    .map((category) => ({ id: category.id, label: category.name }));
  const roots = categories
    .filter((category) => category.parent_category_id === null)
    .map((category) => ({ id: category.id, name: category.name, kind: category.kind }));

  const accountOptions = financialAccounts.map((financialAccount) => ({
    id: financialAccount.id,
    name: financialAccount.name,
    currencyCode: financialAccount.currency_code,
  }));

  const defaultCurrency = account.default_currency || "COP";
  const monthTransactionsDefault = transactions.filter(
    (transaction) => transaction.currency_code === defaultCurrency,
  );
  const monthIncome = monthTransactionsDefault
    .filter((tx) => tx.direction === "income")
    .reduce((sum, tx) => sum + Number(tx.amount), 0);
  const monthExpense = monthTransactionsDefault
    .filter((tx) => tx.direction === "expense")
    .reduce((sum, tx) => sum + Number(tx.amount), 0);
  const monthNet = monthIncome - monthExpense;

  const expenseByCategory = new Map<string, number>();
  for (const tx of monthTransactionsDefault) {
    if (tx.direction !== "expense") continue;
    const label = categoryById.get(tx.category_id)?.name ?? "Sin categoría";
    expenseByCategory.set(label, (expenseByCategory.get(label) ?? 0) + Number(tx.amount));
  }
  const donutSegments = [...expenseByCategory.entries()].map(([label, value]) => ({
    label,
    value,
  }));

  const totalBalanceDefault = financialAccounts
    .filter((fa) => fa.currency_code === defaultCurrency)
    .reduce((total, fa) => {
      const movement = balanceTransactions
        .filter(
          (tx) =>
            tx.financial_account_id === fa.id && tx.currency_code === fa.currency_code,
        )
        .reduce(
          (sum, tx) => sum + (tx.direction === "income" ? Number(tx.amount) : -Number(tx.amount)),
          0,
        );
      return total + Number(fa.opening_balance) + movement;
    }, 0);

  const monthLabel = new Intl.DateTimeFormat("es-CO", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${month}-01T00:00:00.000Z`));
  const capitalizedMonth = monthLabel[0].toUpperCase() + monthLabel.slice(1);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div>
      <header className="planner-page-header">
        <div>
          <p className="planner-eyebrow">Personal · {capitalizedMonth}</p>
          <h1>Mis finanzas</h1>
        </div>
        <div className="planner-action-row">
          <form action="/personal/finance" method="get" className="planner-month-form">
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
            buttonLabel="Movimiento"
            title="Nuevo movimiento"
            subtitle="Registra un ingreso o gasto personal."
            buttonClassName="basic-button basic-button-primary"
            icon={<IconPlus size={16} />}
            size="sm"
          >
            <PersonalTransactionForm
              accounts={accountOptions}
              incomeCategories={incomeCategories}
              expenseCategories={expenseCategories}
              today={today}
            />
          </Modal>
        </div>
      </header>

      <nav className="basic-subnav" aria-label="Acciones rápidas">
        <Modal
          buttonLabel="Billetera"
          title="Nueva billetera"
          subtitle="Crea una cuenta personal en COP o USD."
          buttonClassName="basic-button basic-button-sm"
          icon={<IconWallet size={14} />}
          size="sm"
        >
          <FinancialAccountForm />
        </Modal>
        <Modal
          buttonLabel="Categoría"
          title="Nueva categoría"
          subtitle="Organiza tus ingresos y gastos."
          buttonClassName="basic-button basic-button-sm"
          icon={<IconTag size={14} />}
          size="sm"
        >
          <PersonalCategoryForm roots={roots} />
        </Modal>
        <Modal
          buttonLabel="Presupuesto"
          title="Presupuesto mensual"
          subtitle={`Límite para ${capitalizedMonth}.`}
          buttonClassName="basic-button basic-button-sm"
          icon={<IconChart size={14} />}
          size="sm"
        >
          <PersonalBudgetForm expenseCategories={expenseCategories} month={month} />
        </Modal>
        <Link href="/personal/investments" className="basic-button basic-button-sm">
          <IconSwap size={14} />
          <span>Capital</span>
        </Link>
      </nav>

      <section className="planner-kpi-grid" aria-label="Resumen financiero personal">
        <article className="planner-kpi-card balance-kpi">
          <div className="planner-kpi-top">
            <span>Saldo ({defaultCurrency})</span>
            <span className="planner-kpi-icon">
              <IconWallet size={14} />
            </span>
          </div>
          <strong>{formatMoney(totalBalanceDefault, defaultCurrency)}</strong>
          <small>{financialAccounts.length} billetera(s)</small>
        </article>
        <article className="planner-kpi-card income-kpi">
          <div className="planner-kpi-top">
            <span>Ingresos</span>
            <span className="planner-kpi-icon">
              <IconTrendingUp size={14} />
            </span>
          </div>
          <strong>{formatMoney(monthIncome, defaultCurrency)}</strong>
          <small>{capitalizedMonth}</small>
        </article>
        <article className="planner-kpi-card expense-kpi">
          <div className="planner-kpi-top">
            <span>Gastos</span>
            <span className="planner-kpi-icon">
              <IconTrendingDown size={14} />
            </span>
          </div>
          <strong>{formatMoney(monthExpense, defaultCurrency)}</strong>
          <small>{capitalizedMonth}</small>
        </article>
        <article className="planner-kpi-card alert-kpi">
          <div className="planner-kpi-top">
            <span>Balance</span>
            <span className="planner-kpi-icon">
              <IconChart size={14} />
            </span>
          </div>
          <strong>{formatMoney(monthNet, defaultCurrency)}</strong>
          <small>{monthNet >= 0 ? "Superávit" : "Déficit"}</small>
        </article>
      </section>

      <ViewTabs
        ariaLabel="Vistas de finanzas personales"
        tabs={[
          {
            id: "movements",
            label: "Movimientos",
            count: transactions.length,
            content:
              transactions.length > 0 ? (
                <section className="planner-card planner-card-flush">
                  <div className="p-list">
                    {transactions.map((transaction) => {
                      const category = categoryById.get(transaction.category_id);
                      const financialAccount = accountById.get(transaction.financial_account_id);
                      const isIncome = transaction.direction === "income";

                      return (
                        <article key={transaction.id} className="p-list-row">
                          <div className="p-list-main">
                            <p className="p-list-title">{category?.name ?? "Categoría"}</p>
                            <p className="p-list-meta">
                              {financialAccount?.name ?? "Billetera"} · {transaction.occurred_on}
                              {transaction.note ? ` · ${transaction.note}` : ""}
                            </p>
                          </div>
                          <p className={isIncome ? "p-amount-in" : "p-amount-out"}>
                            {isIncome ? "+" : "-"}
                            {formatMoney(transaction.amount, transaction.currency_code)}
                          </p>
                        </article>
                      );
                    })}
                  </div>
                </section>
              ) : (
                <EmptyState
                  icon={<IconSwap size={18} />}
                  title="Sin movimientos este mes"
                  description="Usa el botón «Movimiento» para registrar tu primer ingreso o gasto."
                />
              ),
          },
          {
            id: "wallets",
            label: "Billeteras",
            count: financialAccounts.length,
            content:
              financialAccounts.length > 0 ? (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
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
                    const balance = Number(financialAccount.opening_balance) + movementTotal;

                    return (
                      <article key={financialAccount.id} className="planner-card">
                        <div className="flex items-center justify-between gap-2">
                          <span className="planner-pill">{financialAccount.currency_code}</span>
                          <IconWallet size={15} style={{ color: "var(--muted)" }} />
                        </div>
                        <h3 className="mt-3 text-sm font-semibold">{financialAccount.name}</h3>
                        <p className="mt-1 text-xl font-bold tracking-tight tabular-nums">
                          {formatMoney(balance, financialAccount.currency_code)}
                        </p>
                        <p className="p-hint mt-1">
                          Inicial:{" "}
                          {formatMoney(financialAccount.opening_balance, financialAccount.currency_code)}
                        </p>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <EmptyState
                  icon={<IconWallet size={18} />}
                  title="Sin billeteras"
                  description="Crea una billetera para llevar el control de tus saldos."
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
                    const category = categoryById.get(budget.category_id);
                    const spent = Number(budget.spent);
                    const limit = Number(budget.amount_limit);
                    const available = Math.max(limit - spent, 0);
                    const percentage = limit > 0 ? (spent / limit) * 100 : 0;
                    const exceeded = spent > limit;

                    return (
                      <article key={budget.budget_id} className="planner-card">
                        <div className="mb-3 flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold">
                            {category?.name ?? "Categoría"}
                          </p>
                          <span
                            className={`planner-pill ${
                              exceeded ? "danger" : percentage >= 80 ? "warn" : ""
                            }`}
                          >
                            {Math.round(percentage)}%
                          </span>
                        </div>
                        <ProgressMeter
                          label={`Avance de ${category?.name ?? "Categoría"}`}
                          percent={percentage}
                          exceeded={exceeded}
                          abovePace={percentage >= 80}
                        />
                        <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                          <div>
                            <span style={{ color: "var(--muted)" }}>Límite</span>
                            <p className="mt-0.5 font-semibold tabular-nums">
                              {formatMoney(limit, budget.currency_code)}
                            </p>
                          </div>
                          <div>
                            <span style={{ color: "var(--muted)" }}>Gastado</span>
                            <p className="mt-0.5 font-semibold tabular-nums">
                              {formatMoney(spent, budget.currency_code)}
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
                              {formatMoney(exceeded ? spent - limit : available, budget.currency_code)}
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
                  description="Define límites mensuales por categoría desde el botón «Presupuesto»."
                />
              ),
          },
          {
            id: "chart",
            label: "Gráfico",
            content: (
              <section className="planner-card">
                <div className="planner-card-header">
                  <h2>Gastos por categoría ({defaultCurrency})</h2>
                </div>
                <DonutChart
                  title="Gastos personales por categoría"
                  centerLabel="Gastado"
                  currency={defaultCurrency}
                  segments={donutSegments}
                  emptyText="Registra gastos este mes para visualizar la distribución."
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
                  description="Crea categorías para clasificar tus ingresos y gastos."
                />
              ),
          },
        ]}
      />
    </div>
  );
}
