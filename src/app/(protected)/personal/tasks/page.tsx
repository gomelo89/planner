import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PersonalTaskCard, PersonalTaskCreateForm } from "./task-forms";
import { Modal } from "@/components/modal";
import { ViewTabs } from "@/components/view-tabs";
import { EmptyState } from "@/components/form-controls";
import { TaskDistributionBar } from "@/components/charts";
import { IconCheck, IconPlus, IconTasks } from "@/components/icons";

export default function PersonalTasksPage() {
  return (
    <Suspense fallback={<div className="planner-loading">Cargando tareas...</div>}>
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

  const renderGrid = (items: typeof personalTasks, emptyTitle: string, emptyDesc: string) =>
    items.length > 0 ? (
      <div className="grid gap-2.5 md:grid-cols-2">
        {items.map((task) => (
          <PersonalTaskCard key={task.id} task={task} />
        ))}
      </div>
    ) : (
      <EmptyState
        icon={<IconCheck size={18} />}
        title={emptyTitle}
        description={emptyDesc}
      />
    );

  return (
    <div>
      <header className="planner-page-header">
        <div>
          <p className="planner-eyebrow">Personal</p>
          <h1>Mis tareas</h1>
          <p>Pendientes privados con prioridad y fechas límite.</p>
        </div>
        <Modal
          buttonLabel="Nueva tarea"
          title="Nueva tarea personal"
          subtitle="Solo visible en tu cuenta."
          buttonClassName="basic-button basic-button-primary"
          icon={<IconPlus size={16} />}
          size="sm"
        >
          <PersonalTaskCreateForm />
        </Modal>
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
        ariaLabel="Filtrar tareas personales"
        defaultTab={overdueTasks.length > 0 ? "overdue" : "open"}
        tabs={[
          {
            id: "open",
            label: "Activas",
            count: openTasks.length,
            content: renderGrid(
              openTasks,
              "Todo al día",
              "No tienes tareas pendientes en este momento.",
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
              "Excelente, vas al día con tus fechas límite.",
            ),
          },
          {
            id: "today",
            label: "Hoy",
            count: todayTasks.length,
            content: renderGrid(
              todayTasks,
              "Nada para hoy",
              "No hay tareas programadas para la fecha de hoy.",
            ),
          },
          {
            id: "upcoming",
            label: "Próximas",
            count: upcomingTasks.length,
            content: renderGrid(
              upcomingTasks,
              "Sin próximas tareas",
              "Crea una nueva tarea para planear lo que viene.",
            ),
          },
          {
            id: "closed",
            label: "Cerradas",
            count: closedTasks.length,
            content: renderGrid(
              closedTasks,
              "Sin tareas cerradas",
              "Las tareas completadas o canceladas aparecerán aquí.",
            ),
          },
        ]}
      />

      {personalTasks.length === 0 && (
        <div className="mt-4">
          <Link href="/" className="planner-back-link">
            <IconTasks size={14} />
            <span>Volver al resumen</span>
          </Link>
        </div>
      )}
    </div>
  );
}
