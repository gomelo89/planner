import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ComparisonBarChart, DonutChart } from "@/components/charts";
import { PersonalTaskCard, PersonalTaskCreateForm } from "./personal/tasks/task-forms";
import { Modal } from "@/components/modal";
import { ViewTabs } from "@/components/view-tabs";
import { EmptyState } from "@/components/form-controls";
import {
  IconArrowUpRight,
  IconBell,
  IconBriefcase,
  IconChart,
  IconHouseholds,
  IconPlus,
  IconSwap,
  IconTasks,
  IconTrendingDown,
  IconTrendingUp,
  IconWallet,
} from "@/components/icons";

export default async function GlobalDashboard() {
  const user = await requireUser();
  const supabase = await createClient();

  const [accountResult, membershipsResult, notificationResult] = await Promise.all([
    supabase
      .from("personal_accounts")
      .select("id")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("workspace_memberships")
      .select("workspace_id")
      .eq("user_id", user.id)
      .eq("status", "active"),
    supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("recipient_user_id", user.id)
      .is("read_at", null),
  ]);

  if (accountResult.error) throw accountResult.error;
  if (membershipsResult.error) throw membershipsResult.error;

  const workspaceIds = [
    ...new Set((membershipsResult.data ?? []).map((membership) => membership.workspace_id)),
  ];
  const { data: workspaces, error: workspacesError } =
    workspaceIds.length > 0
      ? await supabase
          .from("workspaces")
          .select("id, name, kind, default_currency")
          .in("id", workspaceIds)
          .order("name", { ascending: true })
      : { data: [], error: null };
  if (workspacesError) throw workspacesError;

  const sharedWorkspaces = workspaces ?? [];
  const households = sharedWorkspaces.filter((workspace) => workspace.kind === "household");
  const businesses = sharedWorkspaces.filter((workspace) => workspace.kind === "business");
  const householdIds = households.map((workspace) => workspace.id);
  const businessIds = businesses.map((workspace) => workspace.id);

  const accountId = accountResult.data?.id;
  const currentMonth = new Date().toISOString().slice(0, 7);
  const monthStart = `${currentMonth}-01`;
  const [year, monthNumber] = currentMonth.split("-").map(Number);
  const monthEnd = `${currentMonth}-${String(
    new Date(Date.UTC(year, monthNumber, 0)).getUTCDate(),
  ).padStart(2, "0")}`;

  const [
    personalTasksResult,
    personalTransactionsResult,
    householdTransactionsResult,
    businessTransactionsResult,
    capitalMovementsResult,
  ] = await Promise.all([
    accountId
      ? supabase
          .from("tasks")
          .select("id, title, description, due_at, status, priority")
          .eq("personal_account_id", accountId)
          .in("status", ["todo", "in_progress"])
          .order("due_at", { ascending: true, nullsFirst: false })
          .limit(6)
      : Promise.resolve({ data: [], error: null }),
    accountId
      ? supabase
          .from("transactions")
          .select("direction, amount, currency_code")
          .eq("personal_account_id", accountId)
          .is("workspace_id", null)
          .eq("status", "active")
          .gte("occurred_on", monthStart)
          .lte("occurred_on", monthEnd)
      : Promise.resolve({ data: [], error: null }),
    householdIds.length > 0
      ? supabase
          .from("transactions")
          .select("direction, amount, currency_code")
          .in("workspace_id", householdIds)
          .eq("status", "active")
          .gte("occurred_on", monthStart)
          .lte("occurred_on", monthEnd)
      : Promise.resolve({ data: [], error: null }),
    businessIds.length > 0
      ? supabase
          .from("transactions")
          .select("id, direction, amount, currency_code")
          .in("workspace_id", businessIds)
          .eq("status", "active")
          .gte("occurred_on", monthStart)
          .lte("occurred_on", monthEnd)
      : Promise.resolve({ data: [], error: null }),
    businessIds.length > 0
      ? supabase
          .from("business_capital_movements")
          .select("business_transaction_id")
          .in("workspace_id", businessIds)
          .eq("status", "active")
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (personalTasksResult.error) throw personalTasksResult.error;
  if (personalTransactionsResult.error) throw personalTransactionsResult.error;
  if (householdTransactionsResult.error) throw householdTransactionsResult.error;
  if (businessTransactionsResult.error) throw businessTransactionsResult.error;
  if (capitalMovementsResult.error) throw capitalMovementsResult.error;

  const personalTasks = personalTasksResult.data ?? [];
  const personalTx = personalTransactionsResult.data ?? [];
  const householdTx = householdTransactionsResult.data ?? [];
  const capitalBusinessTransactionIds = new Set(
    (capitalMovementsResult.data ?? []).map((movement) => movement.business_transaction_id),
  );
  const operatingBusinessTx = (businessTransactionsResult.data ?? []).filter(
    (transaction) => !capitalBusinessTransactionIds.has(transaction.id),
  );

  const hasNonCop = [...personalTx, ...householdTx, ...operatingBusinessTx].some(
    (tx) => tx.currency_code && tx.currency_code !== "COP",
  );

  const sumCop = (
    transactions: { direction: string; amount: number | string; currency_code?: string }[],
  ) =>
    transactions
      .filter((tx) => !tx.currency_code || tx.currency_code === "COP")
      .reduce(
        (totals, transaction) => {
          const amount = Number(transaction.amount);
          if (transaction.direction === "income") totals.income += amount;
          if (transaction.direction === "expense") totals.expenses += amount;
          return totals;
        },
        { income: 0, expenses: 0 },
      );

  const personalTotals = sumCop(personalTx);
  const householdTotals = sumCop(householdTx);
  const businessTotals = sumCop(operatingBusinessTx);

  const operatingIncome =
    personalTotals.income + householdTotals.income + businessTotals.income;
  const operatingExpenses =
    personalTotals.expenses + householdTotals.expenses + businessTotals.expenses;
  const operatingNet = operatingIncome - operatingExpenses;

  const formatCop = (value: number) =>
    new Intl.NumberFormat("es-CO", {
      style: "currency",
      currency: "COP",
      maximumFractionDigits: 0,
    }).format(value);

  const monthLabel = new Intl.DateTimeFormat("es-CO", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${currentMonth}-01T00:00:00.000Z`));
  const capitalizedMonth = monthLabel[0].toUpperCase() + monthLabel.slice(1);

  return (
    <div>
      <header className="planner-page-header">
        <div>
          <p className="planner-eyebrow">{capitalizedMonth}</p>
          <h1>Resumen</h1>
        </div>
        <div className="planner-action-row">
          <Modal
            buttonLabel="Nueva tarea"
            title="Nueva tarea personal"
            subtitle="Agrégala rápido a tu lista privada."
            buttonClassName="basic-button basic-button-primary"
            icon={<IconPlus size={16} />}
            size="sm"
          >
            <PersonalTaskCreateForm />
          </Modal>
          <Link href="/personal/finance" className="basic-button">
            <IconWallet size={15} />
            <span>Finanzas</span>
          </Link>
        </div>
      </header>

      <section className="planner-kpi-grid" aria-label="Indicadores del mes">
        <article className="planner-kpi-card income-kpi">
          <div className="planner-kpi-top">
            <span>Ingresos</span>
            <span className="planner-kpi-icon">
              <IconTrendingUp size={14} />
            </span>
          </div>
          <strong>{formatCop(operatingIncome)}</strong>
          <small>{hasNonCop ? "Solo COP" : "Mes actual"}</small>
        </article>

        <article className="planner-kpi-card expense-kpi">
          <div className="planner-kpi-top">
            <span>Gastos</span>
            <span className="planner-kpi-icon">
              <IconTrendingDown size={14} />
            </span>
          </div>
          <strong>{formatCop(operatingExpenses)}</strong>
          <small>{hasNonCop ? "Solo COP" : "Operativos"}</small>
        </article>

        <article className="planner-kpi-card balance-kpi">
          <div className="planner-kpi-top">
            <span>Neto</span>
            <span className="planner-kpi-icon">
              <IconChart size={14} />
            </span>
          </div>
          <strong>{formatCop(operatingNet)}</strong>
          <small>Sin capital</small>
        </article>

        <article className="planner-kpi-card alert-kpi">
          <div className="planner-kpi-top">
            <span>Alertas</span>
            <span className="planner-kpi-icon">
              <IconBell size={14} />
            </span>
          </div>
          <strong>{notificationResult.count ?? 0}</strong>
          <Link href="/notifications">Abrir →</Link>
        </article>
      </section>

      {hasNonCop && (
        <p className="p-note mb-4">
          Este resumen agrupa movimientos en <strong>COP</strong>. Revisa los espacios en{" "}
          <strong>USD</strong> dentro de su propia vista financiera.
        </p>
      )}

      <ViewTabs
        ariaLabel="Secciones del resumen"
        tabs={[
          {
            id: "overview",
            label: "Panorama",
            content: (
              <div className="planner-dashboard-grid equal">
                <article className="planner-card">
                  <div className="planner-card-header">
                    <h2>Ingresos vs. gastos</h2>
                  </div>
                  <ComparisonBarChart
                    currency="COP"
                    groups={[
                      {
                        label: "Personal",
                        income: personalTotals.income,
                        expense: personalTotals.expenses,
                      },
                      {
                        label: "Hogares",
                        income: householdTotals.income,
                        expense: householdTotals.expenses,
                      },
                      {
                        label: "Negocios",
                        income: businessTotals.income,
                        expense: businessTotals.expenses,
                      },
                    ]}
                  />
                </article>

                <article className="planner-card">
                  <div className="planner-card-header">
                    <h2>Distribución de gastos</h2>
                  </div>
                  <DonutChart
                    title="Distribución de gastos operativos"
                    centerLabel="Gastos"
                    currency="COP"
                    emptyText="Registra gastos este mes para ver el reparto."
                    segments={[
                      { label: "Personal", value: personalTotals.expenses, color: "#3b82f6" },
                      { label: "Hogares", value: householdTotals.expenses, color: "#187252" },
                      { label: "Negocios", value: businessTotals.expenses, color: "#d97706" },
                    ]}
                  />
                </article>
              </div>
            ),
          },
          {
            id: "tasks",
            label: "Próximas tareas",
            count: personalTasks.length,
            content:
              personalTasks.length > 0 ? (
                <div className="grid gap-2.5 md:grid-cols-2">
                  {personalTasks.map((task) => (
                    <PersonalTaskCard key={task.id} task={task} />
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={<IconTasks size={18} />}
                  title="Sin tareas pendientes"
                  description="Disfruta tu día o crea una nueva tarea desde el botón superior."
                />
              ),
          },
          {
            id: "spaces",
            label: "Espacios",
            count: sharedWorkspaces.length + 2,
            content: (
              <div className="grid gap-4">
                <div className="workspace-quick-grid three">
                  {households.map((workspace) => (
                    <Link
                      key={workspace.id}
                      href={`/workspaces/${workspace.id}`}
                      className="workspace-quick-card household"
                    >
                      <div className="workspace-quick-card-top">
                        <span className="workspace-quick-badge">
                          <IconHouseholds size={12} />
                          Hogar
                        </span>
                        <IconArrowUpRight size={14} style={{ color: "var(--muted)" }} />
                      </div>
                      <strong>{workspace.name}</strong>
                      <small>Presupuestos · tareas · mercado</small>
                    </Link>
                  ))}
                  {businesses.map((workspace) => (
                    <Link
                      key={workspace.id}
                      href={`/businesses/${workspace.id}`}
                      className="workspace-quick-card business"
                    >
                      <div className="workspace-quick-card-top">
                        <span className="workspace-quick-badge">
                          <IconBriefcase size={12} />
                          {workspace.default_currency}
                        </span>
                        <IconArrowUpRight size={14} style={{ color: "var(--muted)" }} />
                      </div>
                      <strong>{workspace.name}</strong>
                      <small>Finanzas · tareas · capital</small>
                    </Link>
                  ))}
                  <Link href="/personal/finance" className="workspace-quick-card personal">
                    <div className="workspace-quick-card-top">
                      <span className="workspace-quick-badge">
                        <IconWallet size={12} />
                        Personal
                      </span>
                      <IconArrowUpRight size={14} style={{ color: "var(--muted)" }} />
                    </div>
                    <strong>Mis finanzas</strong>
                    <small>Billeteras y presupuestos</small>
                  </Link>
                  <Link href="/personal/tasks" className="workspace-quick-card personal">
                    <div className="workspace-quick-card-top">
                      <span className="workspace-quick-badge">
                        <IconTasks size={12} />
                        Personal
                      </span>
                      <IconArrowUpRight size={14} style={{ color: "var(--muted)" }} />
                    </div>
                    <strong>Mis tareas</strong>
                    <small>Pendientes privados</small>
                  </Link>
                </div>

                <section className="planner-transfer-strip">
                  <div>
                    <h2>Capital y utilidades</h2>
                    <p>Registra aportes o retiros entre tus billeteras y tus negocios.</p>
                  </div>
                  <Link href="/personal/investments" className="basic-button basic-button-sm">
                    <IconSwap size={14} />
                    <span>Gestionar</span>
                  </Link>
                </section>
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}
