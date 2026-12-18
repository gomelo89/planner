import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PersonalTaskCreateForm, PersonalTaskStatusForm } from "./task-forms";
import { Modal } from "@/components/modal";
import { TaskDistributionBar } from "@/components/charts";
import { IconArrowLeft, IconCalendar, IconPlus } from "@/components/icons";

const statusLabels: Record<string, string> = {
  todo: "Pendiente",
  in_progress: "En curso",
  done: "Completada",
  cancelled: "Cancelada",
};

export default function PersonalTasksPage() {
  return (
    <Suspense fallback={<div className="planner-loading">Cargando tus tareas...</div>}>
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

  if (accountError) throw accountError;
  if (!account) throw new Error("No se encontró la cuenta personal del usuario.");

  const { data: tasks, error: tasksError } = await supabase
    .from("tasks")
    .select("id, title, description, status, priority, due_at")
    .eq("personal_account_id", account.id)
    .is("workspace_id", null)
    .order("due_at", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false });

  if (tasksError) throw tasksError;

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
                isOverdue
                  ? "danger"
                  : task.status === "in_progress"
                    ? "warn"
                    : task.status === "done"
                      ? ""
                      : "neutral"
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
        {task.due_at && (
          <p
            className={`mt-2.5 inline-flex items-center gap-1.5 text-xs ${
              isOverdue ? "font-bold text-[#b42318]" : "text-[#66756b]"
            }`}
          >
            <IconCalendar size={14} />
            <span>
              {isOverdue ? "Vencida: " : "Vence: "}
              {formatDueDate(task.due_at)}
            </span>
          </p>
        )}
        <div className="mt-3 border-t border-[#e5ebe3] pt-3">
          <PersonalTaskStatusForm
            taskId={task.id}
            status={task.status}
            dueOn={task.due_at}
            priority={task.priority}
          />
        </div>
      </article>
    );
  }

  return (
    <div>
      <Link href="/" className="planner-back-link">
        <IconArrowLeft size={15} />
        <span>Volver al resumen</span>
      </Link>

      <header className="planner-page-header">
        <div>
          <p className="planner-eyebrow">Espacio personal</p>
          <h1>Mis tareas</h1>
          <p>Pendientes privados con prioridad y fechas límite.</p>
        </div>
        <Modal
          buttonLabel="Nueva tarea"
          title="Nueva tarea personal"
          subtitle="Solo visible en tu cuenta."
          buttonClassName="basic-button basic-button-primary"
          icon={<IconPlus size={17} />}
        >
          <PersonalTaskCreateForm />
        </Modal>
      </header>

      <section className="planner-card mb-4">
        <div className="planner-card-header">
          <div>
            <p className="planner-eyebrow">Progreso</p>
            <h2>Panorama de pendientes</h2>
          </div>
          <span className="planner-pill neutral">{personalTasks.length} total</span>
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
            <p className="planner-empty md:col-span-2">Aún no tienes tareas cerradas.</p>
          )}
        </div>
      </section>
    </div>
  );
}
