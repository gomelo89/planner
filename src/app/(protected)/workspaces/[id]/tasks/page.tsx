import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { TaskCreateForm, TaskStatusForm } from "./task-forms";
import { Modal } from "@/components/modal";
import { TaskDistributionBar } from "@/components/charts";
import { IconArrowLeft, IconCalendar, IconPlus } from "@/components/icons";

type TasksPageProps = {
  params: Promise<{ id: string }>;
};

const statusLabels: Record<string, string> = {
  todo: "Pendiente",
  in_progress: "En curso",
  done: "Completada",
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
      <div className="planner-card">
        <p className="planner-empty">No tienes permiso para consultar las tareas de este hogar.</p>
        <Link href={`/workspaces/${id}`} className="planner-back-link mt-3 mb-0">
          <IconArrowLeft size={15} />
          <span>Volver al hogar</span>
        </Link>
      </div>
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
        label: profileById.get(membership.user_id) || "Miembro del hogar",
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
    label: profileById.get(membership.user_id) || "Miembro del hogar",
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

  function TaskCard({ task }: { task: (typeof tasks)[number] }) {
    const taskAssigneeIds = assigneesByTaskId.get(task.id) ??
      (task.assignee_membership_id ? [task.assignee_membership_id] : []);
    const assignee = taskAssigneeIds.length === 0
      ? "Sin asignar"
      : memberships.length > 0 && taskAssigneeIds.length === memberships.length
        ? "Todo el hogar"
        : taskAssigneeIds.map((membershipId) => memberById.get(membershipId)?.label ?? "Miembro").join(", ");
    const creator = task.created_by_membership_id
      ? memberById.get(task.created_by_membership_id)?.label ?? "Miembro"
      : "Miembro";
    const isOverdue =
      task.due_at !== null &&
      task.status !== "done" &&
      task.status !== "cancelled" &&
      task.due_at.slice(0, 10) < today;

    return (
      <article className="rounded-2xl border border-[#ecf0ea] bg-[#f8faf7] p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-bold text-[#1b2b21]">{task.title}</h3>
            {task.description && (
              <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-[#66756b]">
                {task.description}
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <span
              className={`planner-pill ${
                isOverdue ? "danger" : task.status === "in_progress" ? "warn" : ""
              }`}
            >
              {statusLabels[task.status] ?? task.status}
            </span>
            <span
              className={`planner-pill ${
                task.priority === "high" ? "danger" : task.priority === "low" ? "neutral" : ""
              }`}
            >
              {task.priority === "high" ? "Alta" : task.priority === "low" ? "Baja" : "Normal"}
            </span>
          </div>
        </div>
        <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#66756b]">
          <span>Asignada: {assignee}</span>
          <span>Creó: {creator}</span>
          {task.due_at && (
            <span
              className={`inline-flex items-center gap-1 ${
                isOverdue ? "font-bold text-[#b42318]" : ""
              }`}
            >
              <IconCalendar size={13} />
              {formatDueDate(task.due_at)}
            </span>
          )}
        </div>
        {canUpdateTask(task) && (
          <div className="mt-3 border-t border-[#e5ebe3] pt-3">
            <TaskStatusForm
              workspaceId={id}
              taskId={task.id}
              status={task.status}
              priority={task.priority}
            />
          </div>
        )}
      </article>
    );
  }

  return (
    <div>
      <Link href={`/workspaces/${id}`} className="planner-back-link">
        <IconArrowLeft size={15} />
        <span>Volver a {workspace.name}</span>
      </Link>

      <header className="planner-page-header">
        <div>
          <p className="planner-eyebrow">Tareas compartidas</p>
          <h1>{workspace.name}</h1>
          <p>Asigna pendientes y haz seguimiento a fechas y prioridades.</p>
        </div>
        {canCreate && (
          <Modal
            buttonLabel="Crear tarea"
            title="Nueva tarea del hogar"
            buttonClassName="basic-button basic-button-primary"
            icon={<IconPlus size={17} />}
          >
            <TaskCreateForm workspaceId={id} members={members} />
          </Modal>
        )}
      </header>

      <section className="planner-card mb-4">
        <div className="planner-card-header">
          <div>
            <p className="planner-eyebrow">Estado</p>
            <h2>Resumen del hogar</h2>
          </div>
          <span className="planner-pill neutral">{tasks.length} total</span>
        </div>
        <TaskDistributionBar
          overdue={overdueTasks.length}
          today={todayTasks.length}
          upcoming={upcomingTasks.length}
          done={closedTasks.length}
        />
      </section>

      {[
        { title: "Vencidas", items: overdueTasks, tone: "danger" },
        { title: "Hoy", items: todayTasks, tone: "warn" },
        { title: "Próximas y sin fecha", items: upcomingTasks, tone: "neutral" },
      ].map((group) => (
        <section key={group.title} className="planner-card mb-4">
          <div className="planner-card-header">
            <h2>{group.title}</h2>
            <span className={`planner-pill ${group.items.length > 0 ? group.tone : "neutral"}`}>
              {group.items.length}
            </span>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {group.items.map((task) => (
              <TaskCard key={task.id} task={task} />
            ))}
            {group.items.length === 0 && (
              <p className="planner-empty md:col-span-2">Sin tareas en esta sección.</p>
            )}
          </div>
        </section>
      ))}

      <section className="planner-card">
        <div className="planner-card-header">
          <h2>Completadas y canceladas</h2>
          <span className="planner-pill neutral">{closedTasks.length}</span>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {closedTasks.map((task) => (
            <TaskCard key={task.id} task={task} />
          ))}
          {closedTasks.length === 0 && (
            <p className="planner-empty md:col-span-2">Aún no hay tareas cerradas.</p>
          )}
        </div>
      </section>
    </div>
  );
}
