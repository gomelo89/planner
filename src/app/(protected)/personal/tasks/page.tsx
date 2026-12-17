import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PersonalTaskCreateForm, PersonalTaskStatusForm } from "./task-forms";
import { Modal } from "@/components/modal";

const statusLabels: Record<string, string> = {
  todo: "Pendiente",
  in_progress: "En curso",
  done: "Completada",
  cancelled: "Cancelada",
};

export default function PersonalTasksPage() {
  return (
    <Suspense
      fallback={
        <main className="grid min-h-screen place-items-center bg-[#f4f6f2] text-sm text-[#68776d]">
          Cargando tus tareas...
        </main>
      }
    >
      <PersonalTasks />
    </Suspense>
  );
}

async function PersonalTasks() {
  const user = await requireUser();
  const supabase = await createClient();
  const { data: account, error: accountError } = await supabase
    .from("personal_accounts")
    .select("id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (accountError) {
    throw accountError;
  }
  if (!account) {
    throw new Error("No se encontró la cuenta personal del usuario.");
  }

  const { data: tasks, error: tasksError } = await supabase
    .from("tasks")
    .select("id, title, description, status, priority, due_at")
    .eq("personal_account_id", account.id)
    .is("workspace_id", null)
    .order("due_at", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false });

  if (tasksError) {
    throw tasksError;
  }

  const personalTasks = tasks ?? [];
  const openTasks = personalTasks.filter(
    (task) => task.status === "todo" || task.status === "in_progress",
  );
  const closedTasks = personalTasks.filter(
    (task) => task.status === "done" || task.status === "cancelled",
  );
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

  function formatDueDate(value: string) {
    return new Intl.DateTimeFormat("es-CO", {
      dateStyle: "medium",
      timeZone: "UTC",
    }).format(new Date(value));
  }

  function TaskCard({ task }: { task: (typeof personalTasks)[number] }) {
    const isOverdue =
      task.due_at !== null &&
      task.status !== "done" &&
      task.status !== "cancelled" &&
      task.due_at.slice(0, 10) < new Date().toISOString().slice(0, 10);

    return (
      <article className="rounded-xl border border-[#edf0ec] p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-semibold text-[#304539]">{task.title}</h3>
            {task.description && (
              <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-[#68776d]">
                {task.description}
              </p>
            )}
          </div>
          <span className="rounded-full bg-[#eff4ef] px-3 py-1 text-xs font-medium text-[#477052]">
            {statusLabels[task.status] ?? task.status}
          </span>
          <span className="rounded-full border border-[#dce4da] px-3 py-1 text-xs">
            {task.priority === "high" ? "Alta" : task.priority === "low" ? "Baja" : "Normal"}
          </span>
        </div>
        {task.due_at && (
          <p
            className={`mt-3 text-xs ${
              isOverdue ? "font-semibold text-red-700" : "text-[#7a877e]"
            }`}
          >
            {isOverdue ? "Vencida: " : "Fecha límite: "}
            {formatDueDate(task.due_at)}
          </p>
        )}
        <PersonalTaskStatusForm
          taskId={task.id}
          status={task.status}
          dueOn={task.due_at}
          priority={task.priority}
        />
      </article>
    );
  }

  return (
    <main>
      <div>
        <Link
          href="/"
          className="text-sm font-medium text-[#477052] hover:underline"
        >
          ← Volver al resumen
        </Link>
        <header className="mt-5">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#758279]">
            Espacio personal
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">Mis tareas</h1>
          <p className="mt-2 text-sm leading-6 text-[#68776d]">
            Organiza pendientes privados; no se compartirán con hogares ni emprendimientos.
          </p>
        </header>

        <nav className="basic-subnav" aria-label="Acciones de tareas personales">
          <Modal buttonLabel="Crear tarea" title="Nueva tarea personal" buttonClassName="basic-button basic-button-primary">
            <PersonalTaskCreateForm />
          </Modal>
        </nav>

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
                Aún no tienes tareas cerradas.
              </p>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
