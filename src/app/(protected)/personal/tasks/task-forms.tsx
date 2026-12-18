"use client";
import { useToastActionState } from "@/components/toast-provider";
import { useEffect, useRef } from "react";
import { Modal } from "@/components/modal";
import { IconCalendar } from "@/components/icons";

import {
  createPersonalTask,
  updatePersonalTask,
  type PersonalTaskActionState,
} from "./actions";

const initialState: PersonalTaskActionState = {
  status: "idle",
  message: "",
};

function ActionMessage({ state }: { state: PersonalTaskActionState }) {
  if (!state.message || state.status === "success") {
    return null;
  }

  return (
    <p
      role={state.status === "error" ? "alert" : "status"}
      className={`text-sm ${state.status === "error" ? "text-red-700" : "text-[#214b37]"}`}
    >
      {state.message}
    </p>
  );
}

export function PersonalTaskCreateForm() {
  const [state, formAction, isPending] = useToastActionState(createPersonalTask, initialState);

  return (
    <form action={formAction} className="mt-5 space-y-4">
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Título</span>
        <input
          className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm outline-none transition focus:border-[#568463] focus:ring-4 focus:ring-[#eaf1eb]"
          maxLength={160}
          name="title"
          placeholder="Estudiar, reservar cita, pagar..."
          required
        />
      </label>
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Notas (opcional)</span>
        <textarea
          className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm outline-none transition focus:border-[#568463] focus:ring-4 focus:ring-[#eaf1eb]"
          maxLength={1500}
          name="description"
          rows={3}
        />
      </label>
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Fecha límite (opcional)</span>
        <input
          className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm outline-none transition focus:border-[#568463] focus:ring-4 focus:ring-[#eaf1eb]"
          name="dueOn"
          type="date"
        />
      </label>
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Prioridad</span>
        <select
          className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm"
          defaultValue="normal"
          name="priority"
        >
          <option value="low">Baja</option>
          <option value="normal">Normal</option>
          <option value="high">Alta</option>
        </select>
      </label>
      <ActionMessage state={state} />
      <button
        className="rounded-xl bg-[#193f30] px-5 py-3 text-sm font-semibold text-white hover:bg-[#24533d] disabled:opacity-60"
        disabled={isPending}
        type="submit"
      >
        {isPending ? "Creando..." : "Crear tarea"}
      </button>
    </form>
  );
}

export type PersonalTaskCardData = {
  id: string;
  title: string;
  description: string | null;
  status: string;
  due_at: string | null;
  priority: string;
};

export function PersonalTaskCard({ task }: { task: PersonalTaskCardData }) {
  const action = updatePersonalTask.bind(null, task.id);
  const [state, formAction, isPending] = useToastActionState(action, initialState);
  const dueDate = task.due_at ? task.due_at.slice(0, 10) : "";
  const isOpen = task.status === "todo" || task.status === "in_progress";
  const isOverdue = Boolean(isOpen && dueDate && dueDate < new Date().toISOString().slice(0, 10));
  const statusLabel: Record<string, string> = {
    todo: "Pendiente",
    in_progress: "En curso",
    done: "Completada",
    cancelled: "Cancelada",
  };
  const priorityLabel = task.priority === "high" ? "Alta" : task.priority === "low" ? "Baja" : "Normal";

  return (
    <article className={`planner-task-card ${isOverdue ? "overdue" : ""}`}>
      <div className="planner-task-card-heading">
        <h3>{task.title}</h3>
        <div className="planner-task-card-badges">
          <span className={`planner-task-status ${isOverdue ? "overdue" : task.status}`}>
            {isOverdue ? "Vencida" : statusLabel[task.status] ?? task.status}
          </span>
          <span className="planner-task-priority">{priorityLabel}</span>
        </div>
      </div>
      <p className="planner-task-description">
        {task.description?.trim() || "Sin descripción adicional."}
      </p>
      {task.due_at && (
        <p className={`planner-task-due ${isOverdue ? "overdue" : ""}`}>
          <IconCalendar size={14} />
          Vence {new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(task.due_at))}
        </p>
      )}
      <div className={`planner-task-actions ${isOpen ? "has-quick-actions" : "edit-only"}`}>
        {isOpen && (
          <form action={formAction} className="planner-task-action-form">
            <input type="hidden" name="title" value={task.title} />
            <input type="hidden" name="description" value={task.description ?? ""} />
            <input type="hidden" name="status" value={task.status} />
            <input type="hidden" name="dueOn" value={dueDate} />
            <input type="hidden" name="priority" value={task.priority} />
            <button className="planner-task-action complete" name="quickAction" value="complete" disabled={isPending}>
              Completar
            </button>
            <button className="planner-task-action postpone" name="quickAction" value="postpone" disabled={isPending || !dueDate} title={!dueDate ? "Agrega una fecha límite para poder aplazarla" : "Aplazar un día"}>
              Aplazar
            </button>
            <button className="planner-task-action cancel" name="quickAction" value="cancel" disabled={isPending}>
              Cancelar
            </button>
          </form>
        )}
        <Modal
          buttonLabel="Editar"
          title="Editar tarea"
          subtitle="Actualiza el título, los detalles o la fecha límite."
          buttonClassName="planner-task-action edit"
        >
          <PersonalTaskEditForm task={task} />
        </Modal>
      </div>
      <ActionMessage state={state} />
    </article>
  );
}

function PersonalTaskEditForm({ task }: { task: PersonalTaskCardData }) {
  const action = updatePersonalTask.bind(null, task.id);
  const [state, formAction, isPending] = useToastActionState(action, initialState);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.status === "success") formRef.current?.closest("dialog")?.close();
  }, [state]);

  return (
    <form ref={formRef} action={formAction} className="planner-task-edit-form">
      <label>
        <span>Título</span>
        <input name="title" defaultValue={task.title} maxLength={160} required />
      </label>
      <label>
        <span>Descripción</span>
        <textarea name="description" defaultValue={task.description ?? ""} maxLength={1500} rows={4} />
      </label>
      <div className="planner-task-edit-grid">
        <label>
          <span>Fecha límite</span>
          <input name="dueOn" type="date" defaultValue={task.due_at?.slice(0, 10) ?? ""} />
        </label>
        <label>
          <span>Estado</span>
          <select name="status" defaultValue={task.status}>
            <option value="todo">Pendiente</option>
            <option value="in_progress">En curso</option>
            <option value="done">Completada</option>
            <option value="cancelled">Cancelada</option>
          </select>
        </label>
      </div>
      <label>
        <span>Prioridad</span>
        <select name="priority" defaultValue={task.priority}>
          <option value="low">Baja</option>
          <option value="normal">Normal</option>
          <option value="high">Alta</option>
        </select>
      </label>
      <ActionMessage state={state} />
      <button className="planner-task-edit-save" type="submit" disabled={isPending}>
        {isPending ? "Guardando..." : "Guardar cambios"}
      </button>
    </form>
  );
}
