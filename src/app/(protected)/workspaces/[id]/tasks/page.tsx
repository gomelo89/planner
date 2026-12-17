import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { TaskCreateForm, TaskStatusForm } from "./task-forms";
import { Modal } from "@/components/modal";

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
    <Suspense
      fallback={
        <main className="grid min-h-screen place-items-center bg-[#f4f6f2] text-sm text-[#68776d]">
          Cargando tareas...
        </main>
      }
    >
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

  if (workspaceError) {
    throw workspaceError;
  }
  if (!workspace || workspace.kind !== "household") {
    notFound();
  }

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
    if (result.error) {
      throw result.error;
    }
  }

  if (!readPermissionResult.data) {
    return (
      <main className="min-h-screen bg-[#f4f6f2] px-5 py-8 text-[#1b2b21] sm:px-8">
        <div className="mx-auto max-w-4xl rounded-2xl border border-[#e3e9e1] bg-white p-6">
          <p className="text-sm text-[#68776d]">
            No tienes permiso para consultar las tareas de este hogar.
          </p>
          <Link
            href={`/workspaces/${id}`}
            className="mt-4 inline-flex text-sm font-medium text-[#477052] hover:underline"
          >
            Volver al hogar
          </Link>
        </div>
      </main>
    );
  }

  const memberships = membershipsResult.data ?? [];
  const tasks = tasksResult.data ?? [];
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
  const memberById = new Map(
    memberships.map((membership) => [
      membership.id,
      {
        userId: membership.user_id,
        label: profileById.get(membership.user_id) || "Miembro del hogar",
      },
    ]),
  );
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
            task.assignee_membership_id === currentMembership.id),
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
    const assignee = task.assignee_membership_id
      ? memberById.get(task.assignee_membership_id)?.label ?? "Miembro del hogar"
      : "Sin asignar";
    const creator = task.created_by_membership_id
      ? memberById.get(task.created_by_membership_id)?.label ?? "Miembro del hogar"
      : "Miembro del hogar";
    const isOverdue =
      task.due_at !== null &&
      task.status !== "done" &&
      task.status !== "cancelled" &&
      task.due_at.slice(0, 10) < new Date().toISOString().slice(0, 10);

    return (
      <article key={task.id} className="rounded-xl border border-[#edf0ec] p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-semibold text-[#304539]">{task.title}</h3>
            {task.description && (
              <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-[#68776d]">
                {task.description}
              </p>
            )}
          </div>
          <div className="flex gap-2">
            <span className="rounded-full bg-[#eff4ef] px-3 py-1 text-xs font-medium text-[#477052]">
              {statusLabels[task.status] ?? task.status}
            </span>
            <span className="rounded-full border border-[#dce4da] px-3 py-1 text-xs">
              {task.priority === "high" ? "Alta" : task.priority === "low" ? "Baja" : "Normal"}
            </span>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-[#7a877e]">
          <span>Asignada a: {assignee}</span>
          <span>Creada por: {creator}</span>
          {task.due_at && (
            <span className={isOverdue ? "font-semibold text-red-700" : ""}>
              {isOverdue ? "Vencida: " : "Fecha límite: "}
              {formatDueDate(task.due_at)}
            </span>
          )}
        </div>
        {canUpdateTask(task) && (
          <div className="mt-4 border-t border-[#edf0ec] pt-3">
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
    <main>
      <div>
        <Link
          href={`/workspaces/${id}`}
          className="text-sm font-medium text-[#477052] hover:underline"
        >
          ← Volver a {workspace.name}
        </Link>
        <header className="mt-5">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#758279]">
            Tareas compartidas
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">{workspace.name}</h1>
          <p className="mt-2 text-sm leading-6 text-[#68776d]">
            Asigna pendientes a las personas del hogar y haz seguimiento a sus fechas y estados.
          </p>
        </header>

        {canCreate && (
          <nav className="basic-subnav" aria-label="Acciones de tareas">
            <Modal
              buttonLabel="Crear tarea"
              title="Nueva tarea del hogar"
              buttonClassName="basic-button basic-button-primary"
            >
              <TaskCreateForm workspaceId={id} members={members} />
            </Modal>
          </nav>
        )}

        {[
          { title: "Vencidas", items: overdueTasks },
          { title: "Hoy", items: todayTasks },
          { title: "Próximas y sin fecha", items: upcomingTasks },
        ].map((group) => (
          <section key={group.title} className="mt-5 rounded-2xl border border-[#e3e9e1] bg-white p-5 sm:p-6">
            <h2 className="text-lg font-semibold">{group.title}</h2>
            <div className="mt-4 space-y-3">
              {group.items.map((task) => (
                <TaskCard key={task.id} task={task} />
              ))}
              {group.items.length === 0 && (
                <p className="rounded-xl bg-[#fafbf9] px-4 py-4 text-sm text-[#7a877e]">
                  Sin tareas en esta sección.
                </p>
              )}
            </div>
          </section>
        ))}

        <section className="mt-5 rounded-2xl border border-[#e3e9e1] bg-white p-5 sm:p-6">
          <h2 className="text-lg font-semibold">Completadas y canceladas</h2>
          <div className="mt-4 space-y-3">
            {closedTasks.map((task) => (
              <TaskCard key={task.id} task={task} />
            ))}
            {closedTasks.length === 0 && (
              <p className="rounded-xl bg-[#fafbf9] px-4 py-5 text-sm text-[#7a877e]">
                Aún no hay tareas completadas o canceladas.
              </p>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
