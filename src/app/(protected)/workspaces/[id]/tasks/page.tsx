import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { TaskCreateForm, TaskStatusForm } from "./task-forms";
import { Modal } from "@/components/modal";
import { ViewTabs } from "@/components/view-tabs";
import { EmptyState } from "@/components/form-controls";
import { TaskDistributionBar } from "@/components/charts";
import { IconArrowLeft, IconCalendar, IconCheck, IconEdit, IconPlus } from "@/components/icons";

type TasksPageProps = {
  params: Promise<{ id: string }>;
};

const statusLabels: Record<string, string> = {
  todo: "Pendiente",
  in_progress: "En curso",
  done: "Hecha",
  cancelled: "Cancelada",
};

export default function HouseholdTasksPage({ params }: TasksPageProps) {
  return (
    <Suspense fallback={<div className="planner-loading">Cargando tareas...</div>}>
      <HouseholdTasks params={params} />
    </Suspense>
  );
}

async function HouseholdTasks({ params }: TasksPageProps) {
  const { id } = await params;
  const user = await requireUser();
  const supabase = await createClient();
  const { data: workspace, error: workspaceError } = await supabase
    .from("workspaces")
    .select("id, name, kind")
    .eq("id", id)
    .maybeSingle();

  if (workspaceError) throw workspaceError;
  if (!workspace || workspace.kind !== "household") notFound();

  const [
    membershipsResult,
    tasksResult,
    readPermissionResult,
    createPermissionResult,
    managePermissionResult,
    updateOwnPermissionResult,
  ] = await Promise.all([
    supabase
      .from("workspace_memberships")
      .select("id, user_id")
      .eq("workspace_id", id)
      .eq("status", "active"),
    supabase
      .from("tasks")
      .select(
        "id, title, description, status, priority, due_at, created_at, created_by_membership_id, assignee_membership_id",
      )
      .eq("workspace_id", id)
      .order("due_at", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: false }),
    supabase.rpc("has_workspace_permission", {
      p_workspace_id: id,
      p_permission_code: "tasks:read",
    }),
    supabase.rpc("has_workspace_permission", {
      p_workspace_id: id,
      p_permission_code: "tasks:create",
    }),
    supabase.rpc("has_workspace_permission", {
      p_workspace_id: id,
      p_permission_code: "tasks:manage",
    }),
    supabase.rpc("has_workspace_permission", {
      p_workspace_id: id,
      p_permission_code: "tasks:update:own",
    }),
  ]);

  for (const result of [
    membershipsResult,
    tasksResult,
    readPermissionResult,
    createPermissionResult,
    managePermissionResult,
    updateOwnPermissionResult,
  ]) {
    if (result.error) throw result.error;
  }

  if (!readPermissionResult.data) {
    return (
      <EmptyState
        title="Sin acceso"
        description="No tienes permiso para consultar las tareas de este hogar."
        action={
          <Link href={`/workspaces/${id}`} className="basic-button basic-button-sm">
            Volver al hogar
          </Link>
        }
      />
    );
  }

  const memberships = membershipsResult.data ?? [];
  const tasks = tasksResult.data ?? [];
  const taskIds = tasks.map((task) => task.id);
  const { data: taskAssigneeRows, error: taskAssigneeError } =
    taskIds.length > 0
      ? await supabase
          .from("task_assignees")
          .select("task_id, membership_id")
          .eq("workspace_id", id)
          .in("task_id", taskIds)
      : { data: [], error: null };
  if (taskAssigneeError) throw taskAssigneeError;
  const userIds = [...new Set(memberships.map((membership) => membership.user_id))];
  const { data: profiles, error: profilesError } =
    userIds.length > 0
      ? await supabase.from("profiles").select("id, display_name").in("id", userIds)
      : { data: [], error: null };
  if (profilesError) throw profilesError;

  const profileById = new Map(profiles.map((profile) => [profile.id, profile.display_name]));
  const memberById = new Map(
    memberships.map((membership) => [
      membership.id,
      {
        userId: membership.user_id,
        label: profileById.get(membership.user_id) || "Miembro",
      },
    ]),
  );
  const assigneesByTaskId = new Map<string, string[]>();
  for (const assignment of taskAssigneeRows ?? []) {
    const ids = assigneesByTaskId.get(assignment.task_id) ?? [];
    ids.push(assignment.membership_id);
    assigneesByTaskId.set(assignment.task_id, ids);
  }
  const currentMembership = memberships.find((membership) => membership.user_id === user.id);
  const members = memberships.map((membership) => ({
    id: membership.id,
    label: profileById.get(membership.user_id) || "Miembro",
  }));
  const canManageAll = Boolean(managePermissionResult.data);
  const canUpdateOwn = Boolean(updateOwnPermissionResult.data);
  const canCreate = Boolean(createPermissionResult.data && currentMembership);

  const openTasks = tasks.filter((task) => task.status === "todo" || task.status === "in_progress");
  const closedTasks = tasks.filter((task) => task.status === "done" || task.status === "cancelled");
  const today = new Date().toISOString().slice(0, 10);
  const overdueTasks = openTasks.filter(
    (task) => task.due_at !== null && task.due_at.slice(0, 10) < today,
  );
  const todayTasks = openTasks.filter(
    (task) => task.due_at !== null && task.due_at.slice(0, 10) === today,
  );
  const upcomingTasks = openTasks.filter(
    (task) => task.due_at === null || task.due_at.slice(0, 10) > today,
  );

  function canUpdateTask(task: (typeof tasks)[number]) {
    return (
      canManageAll ||
      Boolean(
        canUpdateOwn &&
          currentMembership &&
          (task.created_by_membership_id === currentMembership.id ||
            task.assignee_membership_id === currentMembership.id ||
            assigneesByTaskId.get(task.id)?.includes(currentMembership.id)),
      )
    );
  }

  function formatDueDate(value: string) {
    return new Intl.DateTimeFormat("es-CO", {
      dateStyle: "medium",
      timeZone: "UTC",
    }).format(new Date(value));
  }

  function renderTaskCard(task: (typeof tasks)[number]) {
    const taskAssigneeIds =
      assigneesByTaskId.get(task.id) ??
      (task.assignee_membership_id ? [task.assignee_membership_id] : []);
    const assignee =
      taskAssigneeIds.length === 0
        ? "Sin asignar"
        : memberships.length > 0 && taskAssigneeIds.length === memberships.length
          ? "Todo el hogar"
          : taskAssigneeIds
              .map((membershipId) => memberById.get(membershipId)?.label ?? "Miembro")
              .join(", ");
    const creator = task.created_by_membership_id
      ? memberById.get(task.created_by_membership_id)?.label ?? "Miembro"
      : "Miembro";
    const isOverdue =
      task.due_at !== null &&
      task.status !== "done" &&
      task.status !== "cancelled" &&
      task.due_at.slice(0, 10) < today;

    return (
      <article key={task.id} className={`planner-task-card ${isOverdue ? "overdue" : ""}`}>
        <div className="planner-task-card-heading">
          <h3>{task.title}</h3>
          <div className="planner-task-card-badges">
            <span className={`planner-task-status ${isOverdue ? "overdue" : task.status}`}>
              {isOverdue ? "Vencida" : statusLabels[task.status] ?? task.status}
            </span>
            <span className={`planner-task-priority ${task.priority}`}>
              {task.priority === "high" ? "Alta" : task.priority === "low" ? "Baja" : "Normal"}
            </span>
          </div>
        </div>
        {task.description && <p className="planner-task-description">{task.description}</p>}
        <div className="planner-task-meta-row">
          <span>Asignada: {assignee}</span>
          <span>Creó: {creator}</span>
          {task.due_at && (
            <span className={`planner-task-due ${isOverdue ? "overdue" : ""}`}>
              <IconCalendar size={12} />
              {formatDueDate(task.due_at)}
            </span>
          )}
        </div>
        {canUpdateTask(task) && (
          <div className="planner-task-actions">
            <Modal
              buttonLabel="Gestionar"
              title={task.title}
              subtitle="Actualiza el estado o prioridad de la tarea."
              buttonClassName="planner-task-action edit"
              icon={<IconEdit size={13} />}
              size="sm"
            >
              <TaskStatusForm
                workspaceId={id}
                taskId={task.id}
                status={task.status}
                priority={task.priority}
              />
            </Modal>
          </div>
        )}
      </article>
    );
  }

  const renderGrid = (items: typeof tasks, title: string, desc: string) =>
    items.length > 0 ? (
      <div className="grid gap-2.5 md:grid-cols-2">{items.map(renderTaskCard)}</div>
    ) : (
      <EmptyState icon={<IconCheck size={18} />} title={title} description={desc} />
    );

  return (
    <div>
      <Link href={`/workspaces/${id}`} className="planner-back-link">
        <IconArrowLeft size={14} />
        <span>Volver a {workspace.name}</span>
      </Link>

      <header className="planner-page-header">
        <div>
          <p className="planner-eyebrow">Tareas compartidas</p>
          <h1>{workspace.name}</h1>
        </div>
        {canCreate && (
          <Modal
            buttonLabel="Nueva tarea"
            title="Nueva tarea del hogar"
            subtitle="Asigna responsables, prioridad y fecha."
            buttonClassName="basic-button basic-button-primary"
            icon={<IconPlus size={16} />}
          >
            <TaskCreateForm workspaceId={id} members={members} />
          </Modal>
        )}
      </header>

      <section className="planner-card mb-5">
        <TaskDistributionBar
          overdue={overdueTasks.length}
          today={todayTasks.length}
          upcoming={upcomingTasks.length}
          done={closedTasks.length}
        />
      </section>

      <ViewTabs
        ariaLabel="Filtrar tareas del hogar"
        defaultTab={overdueTasks.length > 0 ? "overdue" : "open"}
        tabs={[
          {
            id: "open",
            label: "Activas",
            count: openTasks.length,
            content: renderGrid(
              openTasks,
              "Todo al día",
              "No hay tareas compartidas pendientes.",
            ),
          },
          {
            id: "overdue",
            label: "Vencidas",
            count: overdueTasks.length,
            countTone: "danger",
            content: renderGrid(
              overdueTasks,
              "Sin vencidas",
              "El hogar está al día con sus fechas.",
            ),
          },
          {
            id: "today",
            label: "Hoy",
            count: todayTasks.length,
            content: renderGrid(todayTasks, "Nada para hoy", "No vencen tareas hoy."),
          },
          {
            id: "upcoming",
            label: "Próximas",
            count: upcomingTasks.length,
            content: renderGrid(
              upcomingTasks,
              "Sin próximas",
              "Crea una tarea para planear la semana.",
            ),
          },
          {
            id: "closed",
            label: "Cerradas",
            count: closedTasks.length,
            content: renderGrid(
              closedTasks,
              "Sin cerradas",
              "Las tareas completadas o canceladas aparecerán aquí.",
            ),
          },
        ]}
      />
    </div>
  );
}
