import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export default async function GlobalDashboard() {
  const user = await requireUser();
  const supabase = await createClient();
  const [
    accountResult,
    membershipsResult,
    tasksResult,
    notificationResult,
  ] = await Promise.all([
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
        .from("tasks")
        .select("id, title, due_at, status")
        .eq("status", "todo")
        .order("due_at", { ascending: true, nullsFirst: false })
        .limit(6),
      supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("recipient_user_id", user.id)
        .is("read_at", null),
    ]);

  if (accountResult.error) throw accountResult.error;
  if (membershipsResult.error) throw membershipsResult.error;
  if (tasksResult.error) throw tasksResult.error;

  const workspaceIds = [
    ...new Set((membershipsResult.data ?? []).map((membership) => membership.workspace_id)),
  ];
  const { data: workspaces, error: workspacesError } =
    workspaceIds.length > 0
      ? await supabase
          .from("workspaces")
          .select("id, name, kind")
          .in("id", workspaceIds)
          .order("name", { ascending: true })
      : { data: [], error: null };
  if (workspacesError) throw workspacesError;
  const sharedWorkspaces = workspaces ?? [];
  const householdIds = sharedWorkspaces
    .filter((workspace) => workspace.kind === "household")
    .map((workspace) => workspace.id);
  const businessIds = sharedWorkspaces
    .filter((workspace) => workspace.kind === "business")
    .map((workspace) => workspace.id);

  const accountId = accountResult.data?.id;
  let personalTasks: typeof tasksResult.data = [];
  if (accountId) {
    const personalTasksResult = await supabase
      .from("tasks")
      .select("id, title, due_at, status")
      .eq("personal_account_id", accountId)
      .in("status", ["todo", "in_progress"])
      .order("due_at", { ascending: true, nullsFirst: false })
      .limit(6);
    if (personalTasksResult.error) throw personalTasksResult.error;
    personalTasks = personalTasksResult.data ?? [];
  }

  const households = sharedWorkspaces.filter((workspace) => workspace.kind === "household");
  const businesses = sharedWorkspaces.filter((workspace) => workspace.kind === "business");
  const currentMonth = new Date().toISOString().slice(0, 7);
  const monthStart = `${currentMonth}-01`;
  const [year, monthNumber] = currentMonth.split("-").map(Number);
  const monthEnd = `${currentMonth}-${String(
    new Date(Date.UTC(year, monthNumber, 0)).getUTCDate(),
  ).padStart(2, "0")}`;

  const [
    personalTransactionsResult,
    householdTransactionsResult,
    businessTransactionsResult,
    capitalMovementsResult,
  ] = await Promise.all([
    accountId
      ? supabase
          .from("transactions")
          .select("direction, amount")
          .eq("personal_account_id", accountId)
          .is("workspace_id", null)
          .eq("status", "active")
          .gte("occurred_on", monthStart)
          .lte("occurred_on", monthEnd)
      : Promise.resolve({ data: [], error: null }),
    householdIds.length > 0
      ? supabase
          .from("transactions")
          .select("direction, amount")
          .in("workspace_id", householdIds)
          .eq("status", "active")
          .gte("occurred_on", monthStart)
          .lte("occurred_on", monthEnd)
      : Promise.resolve({ data: [], error: null }),
    businessIds.length > 0
      ? supabase
          .from("transactions")
          .select("id, direction, amount")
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
  if (personalTransactionsResult.error) throw personalTransactionsResult.error;
  if (householdTransactionsResult.error) throw householdTransactionsResult.error;
  if (businessTransactionsResult.error) throw businessTransactionsResult.error;
  if (capitalMovementsResult.error) throw capitalMovementsResult.error;

  const sumTransactions = (
    transactions: { direction: string; amount: number | string }[],
  ) =>
    transactions.reduce(
      (totals, transaction) => {
        const amount = Number(transaction.amount);
        if (transaction.direction === "income") totals.income += amount;
        if (transaction.direction === "expense") totals.expenses += amount;
        return totals;
      },
      { income: 0, expenses: 0 },
    );

  const personalTotals = sumTransactions(personalTransactionsResult.data ?? []);
  const householdTotals = sumTransactions(householdTransactionsResult.data ?? []);
  const capitalBusinessTransactionIds = new Set(
    (capitalMovementsResult.data ?? []).map(
      (movement) => movement.business_transaction_id,
    ),
  );
  const operatingBusinessTransactions = (
    businessTransactionsResult.data ?? []
  ).filter((transaction) => !capitalBusinessTransactionIds.has(transaction.id));
  const businessTotals = sumTransactions(operatingBusinessTransactions);
  const operatingIncome = personalTotals.income + householdTotals.income + businessTotals.income;
  const operatingExpenses =
    personalTotals.expenses + householdTotals.expenses + businessTotals.expenses;
  const formatCop = (value: number) =>
    new Intl.NumberFormat("es-CO", {
      style: "currency",
      currency: "COP",
      maximumFractionDigits: 0,
    }).format(value);

  return (
    <div className="global-dashboard">
      <header className="planner-page-header">
        <div>
          <p className="planner-eyebrow">Resumen Global</p>
          <h1>Todos tus espacios</h1>
          <p>Controla tareas y finanzas sin mezclar los movimientos de cada espacio.</p>
        </div>
      </header>

      <section className="planner-kpi-grid" aria-label="Resumen general">
        <article className="planner-kpi-card household-kpi">
          <span>Ingresos operativos</span>
          <strong>{formatCop(operatingIncome)}</strong>
          <small>Mes actual · sin capital</small>
        </article>
        <article className="planner-kpi-card business-kpi">
          <span>Gastos operativos</span>
          <strong>{formatCop(operatingExpenses)}</strong>
          <small>Personal, hogar y negocios</small>
        </article>
        <article className="planner-kpi-card personal-kpi">
          <span>Resultado operativo</span>
          <strong>{formatCop(operatingIncome - operatingExpenses)}</strong>
          <small>Antes de aportes y retiros</small>
        </article>
        <article className="planner-kpi-card alert-kpi">
          <span>Alertas sin leer</span>
          <strong>{notificationResult.count ?? 0}</strong>
          <Link href="/notifications">Ver alertas</Link>
        </article>
      </section>

      <section className="planner-dashboard-grid">
        <article className="planner-card">
          <div className="planner-card-header">
            <div>
              <p className="planner-eyebrow">Espacios</p>
              <h2>Accesos rápidos</h2>
            </div>
          </div>
          <div className="workspace-quick-grid">
            {households.map((workspace) => (
              <Link
                key={workspace.id}
                href={`/workspaces/${workspace.id}`}
                className="workspace-quick-card household"
              >
                <span>Hogar</span>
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
                <span>Emprendimiento</span>
                <strong>{workspace.name}</strong>
                <small>Finanzas · tareas · capital</small>
              </Link>
            ))}
            {workspaces.length === 0 && (
              <p className="planner-empty">Aún no tienes espacios compartidos.</p>
            )}
          </div>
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
            {personalTasks.map((task) => (
              <div key={task.id} className="planner-task-row">
                <div>
                  <strong>{task.title}</strong>
                  {task.due_at && (
                    <small>
                      {new Intl.DateTimeFormat("es-CO", {
                        dateStyle: "medium",
                        timeZone: "UTC",
                      }).format(new Date(task.due_at))}
                    </small>
                  )}
                </div>
                <span>{task.status === "in_progress" ? "En curso" : "Pendiente"}</span>
              </div>
            ))}
            {personalTasks.length === 0 && (
              <p className="planner-empty">No tienes tareas personales pendientes.</p>
            )}
          </div>
        </article>
      </section>

      <section className="planner-card planner-transfer-card">
        <div>
          <p className="planner-eyebrow">Capital y utilidades</p>
          <h2>Conecta el hogar con tus emprendimientos</h2>
          <p>
            Registra aportes de capital y retiros de utilidades sin duplicarlos en el
            resumen operativo.
          </p>
        </div>
        <div className="planner-action-row">
          <Link href="/personal/investments" className="secondary-button">
            Ver aportes y retiros
          </Link>
        </div>
      </section>
    </div>
  );
}
