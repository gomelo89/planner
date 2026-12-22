import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { BusinessTaskCreateForm, BusinessTaskStatusForm } from "./task-forms";
import { Modal } from "@/components/modal";
import { TaskDistributionBar } from "@/components/charts";
import { IconArrowLeft, IconCalendar, IconPlus } from "@/components/icons";

type BusinessTasksProps = {
  params: Promise<{ id: string }>;
};

const statusLabels: Record<string, string> = {
  todo: "Pendiente",
  in_progress: "En curso",
  done: "Completada",
  cancelled: "Cancelada",
};

export default function BusinessTasksPage({ params }: BusinessTasksProps) {
  return (
    <Suspense fallback={<div className="planner-loading">Cargando tareas...</div>}>
      <BusinessTasks params={params} />
    </Suspense>
  );
}

async function BusinessTasks({ params }: BusinessTasksProps) {
  const { id } = await params;
  const user = await requireUser();
  const supabase = await createClient();

  const { data: business, error: businessError } = await supabase
    .from("workspaces")
    .select("id, name, kind")
    .eq("id", id)
    .maybeSingle();
  if (businessError) throw businessError;
  if (!business || business.kind !== "business") notFound();

  const [membershipsResult, tasksResult, readResult, createResult, manageResult, ownResult] =
    await Promise.all([
      supabase
        .from("workspace_memberships")
        .select("id, user_id")
        .eq("workspace_id", id)
        .eq("status", "active"),
      supabase
        .from("tasks")
        .select(
          "id, title, description, status, priority, due_at, created_by_membership_id, assignee_membership_id",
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
    readResult,
    createResult,
    manageResult,
    ownResult,
  ]) {
    if (result.error) throw result.error;
  }
  if (!readResult.data) {
    return (
      <div className="planner-card">
        <p className="planner-empty">No tienes permiso para ver estas tareas.</p>
      </div>
    );
  }

  const memberships = membershipsResult.data ?? [];
  const tasks = tasksResult.data ?? [];
  const userIds = [...new Set(memberships.map((membership) => membership.user_id))];
  const { data: profiles, error: profilesError } =
    userIds.length > 0
      ? await supabase.from("profiles").select("id, display_name").in("id", userIds)
      : { data: [], error: null };
  if (profilesError) throw profilesError;

  const profileById = new Map(profiles.map((profile) => [profile.id, profile.display_name]));
  const currentMembership = memberships.find((membership) => membership.user_id === user.id);
  const members = memberships.map((membership) => ({
    id: membership.id,
    label: profileById.get(membership.user_id) || "Miembro",
  }));
  const canCreate = Boolean(createResult.data && currentMembership);
  const canManage = Boolean(manageResult.data);
  const canUpdateOwn = Boolean(ownResult.data);
  const today = new Date().toISOString().slice(0, 10);
  const openTasks = tasks.filter(
    (task) => task.status === "todo" || task.status === "in_progress",
  );
  const overdueTasks = openTasks.filter(
    (task) => task.due_at !== null && task.due_at.slice(0, 10) < today,
  );
  const todayTasks = openTasks.filter(
    (task) => task.due_at !== null && task.due_at.slice(0, 10) === today,
  );
  const upcomingTasks = openTasks.filter(
    (task) => task.due_at === null || task.due_at.slice(0, 10) > today,
  );
  const closedTasks = tasks.filter(
    (task) => task.status === "done" || task.status === "cancelled",
  );

  function canUpdate(task: (typeof tasks)[number]) {
    return (
      canManage ||
      Boolean(
        canUpdateOwn &&
          currentMembership &&
          (task.created_by_membership_id === currentMembership.id ||
            task.assignee_membership_id === currentMembership.id),
      )
    );
  }

  return (
    <div>
      <Link href={`/businesses/${id}`} className="planner-back-link">
        <IconArrowLeft size={15} />
        <span>Volver a {business.name}</span>
      </Link>

      <header className="planner-page-header">
        <div>
          <p className="planner-eyebrow">Emprendimiento</p>
          <h1>Tareas de {business.name}</h1>
        </div>
        {canCreate && (
          <Modal
            buttonLabel="Crear tarea"
            title="Nueva tarea del emprendimiento"
            buttonClassName="basic-button basic-button-primary"
            icon={<IconPlus size={17} />}
          >
            <BusinessTaskCreateForm businessId={id} members={members} />
          </Modal>
        )}
      </header>

      <section className="planner-card mb-4">
        <div className="planner-card-header">
          <div>
            <p className="planner-eyebrow">Estado</p>
            <h2>Resumen operativo</h2>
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
            {group.items.map((task) => {
              const isOverdue = task.due_at !== null && task.due_at.slice(0, 10) < today;
              return (
                <article
                  key={task.id}
                  className="rounded-2xl border border-[#ecf0ea] bg-[#f8faf7] p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-bold text-[#1b2b21]">{task.title}</h3>
                      {task.description && (
                        <p className="mt-1 text-xs leading-5 text-[#66756b]">{task.description}</p>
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
                          task.priority === "high"
                            ? "danger"
                            : task.priority === "low"
                              ? "neutral"
                              : ""
                        }`}
                      >
                        {task.priority === "high"
                          ? "Alta"
                          : task.priority === "low"
                            ? "Baja"
                            : "Normal"}
                      </span>
                    </div>
                  </div>
                  {task.due_at && (
                    <p
                      className={`mt-2 inline-flex items-center gap-1 text-xs ${
                        isOverdue ? "font-bold text-[#b42318]" : "text-[#66756b]"
                      }`}
                    >
                      <IconCalendar size={13} />
                      {task.due_at.slice(0, 10)}
                    </p>
                  )}
                  {canUpdate(task) && (
                    <div className="mt-3 border-t border-[#e5ebe3] pt-3">
                      <BusinessTaskStatusForm
                        businessId={id}
                        taskId={task.id}
                        status={task.status}
                        priority={task.priority}
                      />
                    </div>
                  )}
                </article>
              );
            })}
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
        <div className="grid gap-2 sm:grid-cols-2">
          {closedTasks.map((task) => (
            <p
              key={task.id}
              className="rounded-xl border border-[#ecf0ea] bg-[#f8faf7] px-3.5 py-2.5 text-sm font-medium text-[#3f5246]"
            >
              {task.title}
            </p>
          ))}
          {closedTasks.length === 0 && (
            <p className="planner-empty">No hay tareas cerradas.</p>
          )}
        </div>
      </section>
    </div>
  );
}
