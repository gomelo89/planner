import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PersonalTaskCard, PersonalTaskCreateForm } from "./task-forms";
import { Modal } from "@/components/modal";
import { TaskDistributionBar } from "@/components/charts";
import { IconArrowLeft, IconPlus } from "@/components/icons";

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
              <PersonalTaskCard key={task.id} task={task} />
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
            <PersonalTaskCard key={task.id} task={task} />
          ))}
          {closedTasks.length === 0 && (
            <p className="planner-empty md:col-span-2">Aún no tienes tareas cerradas.</p>
          )}
        </div>
      </section>
    </div>
  );
}
