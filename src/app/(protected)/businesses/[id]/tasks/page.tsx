import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { BusinessTaskCreateForm, BusinessTaskStatusForm } from "./task-forms";
import { Modal } from "@/components/modal";
import { ViewTabs } from "@/components/view-tabs";
import { EmptyState } from "@/components/form-controls";
import { TaskDistributionBar } from "@/components/charts";
import { IconArrowLeft, IconCalendar, IconCheck, IconEdit, IconPlus } from "@/components/icons";

type BusinessTasksProps = {
  params: Promise<{ id: string }>;
};

const statusLabels: Record<string, string> = {
  todo: "Pendiente",
  in_progress: "En curso",
  done: "Hecha",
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
      <EmptyState
        title="Sin acceso"
        description="No tienes permiso para ver las tareas de este negocio."
      />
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

  const renderCard = (task: (typeof tasks)[number]) => {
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
        {task.due_at && (
          <p className={`planner-task-due ${isOverdue ? "overdue" : ""}`}>
            <IconCalendar size={12} />
            {task.due_at.slice(0, 10)}
          </p>
        )}
        {canUpdate(task) && (
          <div className="planner-task-actions">
            <Modal
              buttonLabel="Gestionar"
              title={task.title}
              subtitle="Actualiza el estado o prioridad."
              buttonClassName="planner-task-action edit"
              icon={<IconEdit size={13} />}
              size="sm"
            >
              <BusinessTaskStatusForm
                businessId={id}
                taskId={task.id}
                status={task.status}
                priority={task.priority}
              />
            </Modal>
          </div>
        )}
      </article>
    );
  };

  const renderGrid = (items: typeof tasks, title: string, desc: string) =>
    items.length > 0 ? (
      <div className="grid gap-2.5 md:grid-cols-2">{items.map(renderCard)}</div>
    ) : (
      <EmptyState icon={<IconCheck size={18} />} title={title} description={desc} />
    );

  return (
    <div>
      <Link href={`/businesses/${id}`} className="planner-back-link">
        <IconArrowLeft size={14} />
        <span>Volver a {business.name}</span>
      </Link>

      <header className="planner-page-header">
        <div>
          <p className="planner-eyebrow">Emprendimiento</p>
          <h1>Tareas de {business.name}</h1>
        </div>
        {canCreate && (
          <Modal
            buttonLabel="Nueva tarea"
            title="Nueva tarea operativa"
            subtitle="Asigna responsable y fecha límite."
            buttonClassName="basic-button basic-button-primary"
            icon={<IconPlus size={16} />}
            size="sm"
          >
            <BusinessTaskCreateForm businessId={id} members={members} />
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
        ariaLabel="Filtrar tareas del negocio"
        defaultTab={overdueTasks.length > 0 ? "overdue" : "open"}
        tabs={[
          {
            id: "open",
            label: "Activas",
            count: openTasks.length,
            content: renderGrid(openTasks, "Todo al día", "Sin tareas pendientes."),
          },
          {
            id: "overdue",
            label: "Vencidas",
            count: overdueTasks.length,
            countTone: "danger",
            content: renderGrid(overdueTasks, "Sin vencidas", "Todo está dentro del plazo."),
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
            content: renderGrid(upcomingTasks, "Sin próximas", "No hay tareas futuras aún."),
          },
          {
            id: "closed",
            label: "Cerradas",
            count: closedTasks.length,
            content: renderGrid(closedTasks, "Sin cerradas", "No hay tareas cerradas aún."),
          },
        ]}
      />
    </div>
  );
}
