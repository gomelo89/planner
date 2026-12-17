import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { BusinessTaskCreateForm, BusinessTaskStatusForm } from "./task-forms";
import { Modal } from "@/components/modal";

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
    <Suspense fallback={<main className="grid min-h-screen place-items-center bg-[#f4f6f2]">Cargando tareas...</main>}>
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
  if (businessError) {
    throw businessError;
  }
  if (!business || business.kind !== "business") {
    notFound();
  }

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
    if (result.error) {
      throw result.error;
    }
  }
  if (!readResult.data) {
    return (
      <main className="min-h-screen bg-[#f4f6f2] px-5 py-8">
        <p className="text-sm text-[#68776d]">No tienes permiso para ver estas tareas.</p>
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
    <main>
      <div>
        <Link
          href={`/businesses/${id}`}
          className="text-sm font-medium text-[#477052] hover:underline"
        >
          ← Volver a {business.name}
        </Link>
        <header className="mt-5">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#758279]">
            Emprendimiento
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">{business.name}</h1>
        </header>

        {canCreate && (
          <nav className="basic-subnav" aria-label="Acciones de tareas del negocio">
            <Modal
              buttonLabel="Crear tarea"
              title="Nueva tarea del emprendimiento"
              buttonClassName="basic-button basic-button-primary"
            >
              <BusinessTaskCreateForm businessId={id} members={members} />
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
              <article key={task.id} className="rounded-xl border border-[#edf0ec] p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-[#304539]">{task.title}</h3>
                    {task.description && (
                      <p className="mt-1 text-sm leading-6 text-[#68776d]">{task.description}</p>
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
                {canUpdate(task) && (
                  <div className="mt-4 border-t border-[#edf0ec] pt-3">
                    <BusinessTaskStatusForm
                      businessId={id}
                      taskId={task.id}
                      status={task.status}
                      priority={task.priority}
                    />
                  </div>
                )}
              </article>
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
              <p key={task.id} className="rounded-xl bg-[#fafbf9] px-4 py-3 text-sm">
                {task.title}
              </p>
            ))}
            {closedTasks.length === 0 && (
              <p className="text-sm text-[#7a877e]">No hay tareas cerradas.</p>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
