import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Modal } from "@/components/modal";
import { EmptyState } from "@/components/form-controls";
import { IconCheck, IconPlus, IconWallet } from "@/components/icons";
import { GoalCreateForm, ChecklistItemToggle, GoalSavingForm } from "./goal-forms";

function money(value: number | string, currency = "COP") {
  return new Intl.NumberFormat("es-CO", { style: "currency", currency, maximumFractionDigits: 0 }).format(Number(value));
}

export default function PersonalGoalsPage() {
  return <Suspense fallback={<div className="planner-loading">Cargando metas...</div>}><PersonalGoals /></Suspense>;
}

async function PersonalGoals() {
  const user = await requireUser();
  const supabase = await createClient();
  const [{ data: account, error: accountError }, { data: goals, error: goalsError }, { data: wallets, error: walletsError }] = await Promise.all([
    supabase.from("personal_accounts").select("id").eq("user_id", user.id).maybeSingle(),
    supabase.from("goals").select("id, title, description, goal_type, status, target_date, target_amount, created_at").is("workspace_id", null).order("status").order("target_date", { ascending: true, nullsFirst: false }).order("created_at", { ascending: false }),
    supabase.from("financial_accounts").select("id, name, currency_code").order("name"),
  ]);
  if (accountError) throw accountError;
  if (goalsError) throw goalsError;
  if (walletsError) throw walletsError;
  if (!account) throw new Error("No se encontró tu cuenta personal.");

  const goalRows = goals ?? [];
  const ids = goalRows.map((goal) => goal.id);
  const [{ data: items, error: itemsError }, { data: savings, error: savingsError }] = await Promise.all([
    ids.length ? supabase.from("goal_checklist_items").select("id, goal_id, title, is_completed, completed_at").in("goal_id", ids).order("position") : Promise.resolve({ data: [], error: null }),
    ids.length ? supabase.from("goal_savings").select("goal_id, amount").in("goal_id", ids) : Promise.resolve({ data: [], error: null }),
  ]);
  if (itemsError) throw itemsError;
  if (savingsError) throw savingsError;
  const itemsByGoal = new Map<string, typeof items>();
  for (const item of items ?? []) itemsByGoal.set(item.goal_id, [...(itemsByGoal.get(item.goal_id) ?? []), item]);
  const savedByGoal = new Map<string, number>();
  for (const saving of savings ?? []) savedByGoal.set(saving.goal_id, (savedByGoal.get(saving.goal_id) ?? 0) + Number(saving.amount));
  const today = new Date().toISOString().slice(0, 10);
  const active = goalRows.filter((goal) => goal.status === "active");
  const finished = goalRows.filter((goal) => goal.status !== "active");

  const renderGoal = (goal: (typeof goalRows)[number]) => {
    const goalItems = itemsByGoal.get(goal.id) ?? [];
    const completedItems = goalItems.filter((item) => item.is_completed).length;
    const saved = savedByGoal.get(goal.id) ?? 0;
    const progress = goal.goal_type === "financial" ? Math.min(100, (saved / Number(goal.target_amount)) * 100) : goalItems.length ? (completedItems / goalItems.length) * 100 : goal.status === "completed" ? 100 : 0;
    return <article className="goal-card" key={goal.id}>
      <div className="goal-card-heading"><div><p className="planner-eyebrow">{goal.goal_type === "financial" ? "Ahorro" : "Checklist"}</p><h2>{goal.title}</h2></div><span className={`planner-task-status ${goal.status}`}>{goal.status === "active" ? "Activa" : goal.status === "completed" ? "Completada" : goal.status}</span></div>
      {goal.description && <p className="planner-task-description">{goal.description}</p>}
      <div className="goal-progress-meta"><strong>{Math.round(progress)}%</strong><span>{goal.goal_type === "financial" ? `${money(saved)} de ${money(goal.target_amount ?? 0)}` : `${completedItems} de ${goalItems.length} pasos`}</span></div>
      <div className="goal-progress-track" role="progressbar" aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${progress}%` }} /></div>
      {goal.target_date && <p className="planner-task-due">Objetivo: {new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${goal.target_date}T00:00:00Z`))}</p>}
      {goal.goal_type === "checklist" && goalItems.length > 0 && <ul className="goal-checklist">{goalItems.map((item) => <li key={item.id}><ChecklistItemToggle itemId={item.id} completed={item.is_completed} /><span className={item.is_completed ? "completed" : ""}>{item.title}</span></li>)}</ul>}
      {goal.goal_type === "financial" && <div className="goal-saving-section"><Modal buttonLabel="Agregar al ahorro" title={`Aportar a ${goal.title}`} subtitle="El aporte se descuenta de la billetera y queda registrado en tus movimientos." buttonClassName="basic-button basic-button-primary basic-button-sm" icon={<IconWallet size={14} />} size="sm"><GoalSavingForm goalId={goal.id} wallets={wallets ?? []} today={today} /></Modal>{Number(goal.target_amount) > saved && <small>Faltan {money(Number(goal.target_amount) - saved)} para completar la meta.</small>}</div>}
    </article>;
  };

  return <div><header className="planner-page-header"><div><p className="planner-eyebrow">Personal</p><h1>Mis metas</h1><p>Convierte tus planes en pasos visibles y avances medibles.</p></div><Modal buttonLabel="Nueva meta" title="Nueva meta personal" subtitle="Crea un checklist o una meta de ahorro." buttonClassName="basic-button basic-button-primary" icon={<IconPlus size={16} />} size="sm"><GoalCreateForm /></Modal></header>
    {goalRows.length === 0 ? <EmptyState icon={<IconCheck size={18} />} title="Aún no tienes metas" description="Crea una meta de checklist o empieza a ahorrar para un objetivo." /> : <><section className="goal-summary"><strong>{active.length}</strong><span>metas activas</span><strong>{finished.length}</strong><span>completadas o pausadas</span></section><div className="goals-grid">{active.map(renderGoal)}{finished.length > 0 && <div className="goals-section-label">Historial</div>}{finished.map(renderGoal)}</div></>}
  </div>;
}
