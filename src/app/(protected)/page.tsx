import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ComparisonBarChart, DonutChart } from "@/components/charts";
import {
  IconArrowUpRight,
  IconBell,
  IconBriefcase,
  IconChart,
  IconHouseholds,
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
          .select("id, title, due_at, status, priority")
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
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="global-dashboard">
      <header className="planner-page-header">
        <div>
          <p className="planner-eyebrow">Resumen · {capitalizedMonth}</p>
          <h1>Todos tus espacios</h1>
          <p>Controla tareas, presupuestos y finanzas desde un solo lugar.</p>
        </div>
        <div className="planner-action-row">
          <Link href="/personal/finance" className="basic-button basic-button-primary">
            <IconWallet size={17} />
            <span>Mis finanzas</span>
          </Link>
          <Link href="/personal/tasks" className="basic-button">
            <IconTasks size={17} />
            <span>Mis tareas</span>
          </Link>
        </div>
      </header>

      <section className="planner-kpi-grid" aria-label="Resumen general del mes">
        <article className="planner-kpi-card income-kpi">
          <div className="planner-kpi-top">
            <span>Ingresos</span>
            <span className="planner-kpi-icon">
              <IconTrendingUp size={16} />
            </span>
          </div>
          <strong>{formatCop(operatingIncome)}</strong>
          <small>{hasNonCop ? "Solo COP · sin capital" : "Mes actual · sin capital"}</small>
        </article>

        <article className="planner-kpi-card expense-kpi">
          <div className="planner-kpi-top">
            <span>Gastos</span>
            <span className="planner-kpi-icon">
              <IconTrendingDown size={16} />
            </span>
          </div>
          <strong>{formatCop(operatingExpenses)}</strong>
          <small>{hasNonCop ? "Solo COP operativo" : "Personal, hogar y negocios"}</small>
        </article>

        <article className="planner-kpi-card balance-kpi">
          <div className="planner-kpi-top">
            <span>Resultado neto</span>
            <span className="planner-kpi-icon">
              <IconChart size={16} />
            </span>
          </div>
          <strong>{formatCop(operatingNet)}</strong>
          <small>Antes de aportes y retiros</small>
        </article>

        <article className="planner-kpi-card alert-kpi">
          <div className="planner-kpi-top">
            <span>Alertas sin leer</span>
            <span className="planner-kpi-icon">
              <IconBell size={16} />
            </span>
          </div>
          <strong>{notificationResult.count ?? 0}</strong>
          <Link href="/notifications">Ver notificaciones →</Link>
        </article>
      </section>

      {hasNonCop && (
        <p className="planner-form-note mb-3">
          Este resumen agrupa movimientos en <strong>COP</strong>. Revisa cada espacio en{" "}
          <strong>USD</strong> dentro de su propia vista financiera.
        </p>
      )}

      <section className="planner-dashboard-grid equal" aria-label="Gráficos financieros">
        <article className="planner-card">
          <div className="planner-card-header">
            <div>
              <p className="planner-eyebrow">Comparativa mensual</p>
              <h2>Ingresos vs. gastos por espacio</h2>
            </div>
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
                label: "Emprendimientos",
                income: businessTotals.income,
                expense: businessTotals.expenses,
              },
            ]}
          />
        </article>

        <article className="planner-card">
          <div className="planner-card-header">
            <div>
              <p className="planner-eyebrow">Distribución</p>
              <h2>Gastos operativos (COP)</h2>
            </div>
          </div>
          <DonutChart
            title="Distribución de gastos operativos"
            centerLabel="Gastos"
            currency="COP"
            emptyText="Registra gastos este mes para ver cómo se reparten."
            segments={[
              { label: "Personal", value: personalTotals.expenses, color: "#3b82f6" },
              { label: "Hogares", value: householdTotals.expenses, color: "#1f6f54" },
              { label: "Emprendimientos", value: businessTotals.expenses, color: "#d97706" },
            ]}
          />
        </article>
      </section>

      <section className="planner-dashboard-grid">
        <article className="planner-card">
          <div className="planner-card-header">
            <div>
              <p className="planner-eyebrow">Espacios</p>
              <h2>Accesos rápidos</h2>
            </div>
            <Link href="/workspaces">Ver todos</Link>
          </div>
          <div className="workspace-quick-grid">
            {households.map((workspace) => (
              <Link
                key={workspace.id}
                href={`/workspaces/${workspace.id}`}
                className="workspace-quick-card household"
              >
                <div className="workspace-quick-card-top">
                  <span className="workspace-quick-badge">
                    <IconHouseholds size={13} />
                    Hogar
                  </span>
                  <IconArrowUpRight size={16} className="text-[#66756b]" />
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
                    <IconBriefcase size={13} />
                    Negocio · {workspace.default_currency}
                  </span>
                  <IconArrowUpRight size={16} className="text-[#66756b]" />
                </div>
                <strong>{workspace.name}</strong>
                <small>Finanzas · tareas · capital</small>
              </Link>
            ))}
            <Link href="/personal/finance" className="workspace-quick-card personal">
              <div className="workspace-quick-card-top">
                <span className="workspace-quick-badge">
                  <IconWallet size={13} />
                  Personal
                </span>
                <IconArrowUpRight size={16} className="text-[#66756b]" />
              </div>
              <strong>Mis finanzas</strong>
              <small>Billeteras · categorías · presupuesto</small>
            </Link>
            <Link href="/personal/tasks" className="workspace-quick-card personal">
              <div className="workspace-quick-card-top">
                <span className="workspace-quick-badge">
                  <IconTasks size={13} />
                  Personal
                </span>
                <IconArrowUpRight size={16} className="text-[#66756b]" />
              </div>
              <strong>Mis tareas</strong>
              <small>Pendientes privados y prioridades</small>
            </Link>
          </div>
          {sharedWorkspaces.length === 0 && (
            <p className="planner-empty mt-3">Aún no tienes espacios compartidos asignados.</p>
          )}
        </article>

        <article className="planner-card">
          <div className="planner-card-header">
            <div>
              <p className="planner-eyebrow">Personal</p>
              <h2>Próximas tareas</h2>
            </div>
            <Link href="/personal/tasks">Ver todas</Link>
          </div>
          <div className="planner-task-list">
            {personalTasks.map((task) => {
              const isOverdue = task.due_at !== null && task.due_at.slice(0, 10) < today;
              return (
                <div key={task.id} className="planner-task-row">
                  <div className="min-w-0">
                    <strong>{task.title}</strong>
                    {task.due_at && (
                      <small className={isOverdue ? "font-semibold !text-[#b42318]" : ""}>
                        {isOverdue ? "Vencida · " : ""}
                        {new Intl.DateTimeFormat("es-CO", {
                          dateStyle: "medium",
                          timeZone: "UTC",
                        }).format(new Date(task.due_at))}
                      </small>
                    )}
                  </div>
                  <span
                    className={`planner-pill ${
                      isOverdue
                        ? "danger"
                        : task.status === "in_progress"
                          ? "warn"
                          : ""
                    }`}
                  >
                    {isOverdue
                      ? "Vencida"
                      : task.status === "in_progress"
                        ? "En curso"
                        : "Pendiente"}
                  </span>
                </div>
              );
            })}
            {personalTasks.length === 0 && (
              <p className="planner-empty">No tienes tareas personales pendientes.</p>
            )}
          </div>
        </article>
      </section>

      <section className="planner-transfer-card">
        <div>
          <p className="planner-eyebrow">Capital y utilidades</p>
          <h2>Conecta tu hogar con tus emprendimientos</h2>
          <p>
            Registra aportes de capital y retiros de utilidades sin duplicarlos en el resumen
            operativo.
          </p>
        </div>
        <div className="planner-action-row">
          <Link href="/personal/investments" className="secondary-button">
            <IconSwap size={17} />
            <span>Aportes y retiros</span>
          </Link>
        </div>
      </section>
    </div>
  );
}
