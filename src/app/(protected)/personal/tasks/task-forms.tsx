"use client";

import { useState } from "react";
import { useToastActionState } from "@/components/toast-provider";
import { Modal } from "@/components/modal";
import { FormActions, FormError, SegmentedChoice } from "@/components/form-controls";
import { IconCalendar, IconCheck, IconClock, IconClose, IconEdit } from "@/components/icons";
import {
  createPersonalTask,
  updatePersonalTask,
  type PersonalTaskActionState,
} from "./actions";

const initialState: PersonalTaskActionState = {
  status: "idle",
  message: "",
};

const priorityOptions = [
  { value: "low" as const, label: "Baja" },
  { value: "normal" as const, label: "Normal" },
  { value: "high" as const, label: "Alta" },
];

export function PersonalTaskCreateForm() {
  const [state, formAction, isPending] = useToastActionState(
    createPersonalTask,
    initialState,
    { successTitle: "Tarea creada" },
  );
  const [priority, setPriority] = useState<"low" | "normal" | "high">("normal");

  return (
    <form action={formAction} className="p-form">
      <label className="p-field">
        <span>Título</span>
        <input
          maxLength={160}
          name="title"
          placeholder="Ej. Pagar servicios, agendar cita..."
          required
          autoFocus
        />
      </label>
      <label className="p-field">
        <span>Notas (opcional)</span>
        <textarea
          maxLength={1500}
          name="description"
          placeholder="Detalles o pasos rápidos..."
          rows={3}
        />
      </label>
      <div className="p-field-row">
        <label className="p-field">
          <span>Fecha límite</span>
          <input name="dueOn" type="date" />
        </label>
        <div className="p-field">
          <span>Prioridad</span>
          <input type="hidden" name="priority" value={priority} />
          <SegmentedChoice
            ariaLabel="Prioridad de la tarea"
            options={priorityOptions}
            value={priority}
            onChange={setPriority}
          />
        </div>
      </div>
      <FormError state={state} />
      <FormActions isPending={isPending} submitLabel="Crear tarea" pendingLabel="Creando..." />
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
  const [state, formAction, isPending] = useToastActionState(action, initialState, {
    closeOnSuccess: false,
    successTitle: "Tarea actualizada",
  });
  const dueDate = task.due_at ? task.due_at.slice(0, 10) : "";
  const isOpen = task.status === "todo" || task.status === "in_progress";
  const isOverdue = Boolean(isOpen && dueDate && dueDate < new Date().toISOString().slice(0, 10));
  const statusLabel: Record<string, string> = {
    todo: "Pendiente",
    in_progress: "En curso",
    done: "Hecha",
    cancelled: "Cancelada",
  };
  const priorityLabel =
    task.priority === "high" ? "Alta" : task.priority === "low" ? "Baja" : "Normal";

  return (
    <article className={`planner-task-card ${isOverdue ? "overdue" : ""}`}>
      <div className="planner-task-card-heading">
        <h3>{task.title}</h3>
        <div className="planner-task-card-badges">
          <span className={`planner-task-status ${isOverdue ? "overdue" : task.status}`}>
            {isOverdue ? "Vencida" : statusLabel[task.status] ?? task.status}
          </span>
          <span className={`planner-task-priority ${task.priority}`}>{priorityLabel}</span>
        </div>
      </div>
      {task.description?.trim() && (
        <p className="planner-task-description">{task.description.trim()}</p>
      )}
      {task.due_at && (
        <p className={`planner-task-due ${isOverdue ? "overdue" : ""}`}>
          <IconCalendar size={13} />
          <span>
            {new Intl.DateTimeFormat("es-CO", {
              dateStyle: "medium",
              timeZone: "UTC",
            }).format(new Date(task.due_at))}
          </span>
        </p>
      )}
      <div className="planner-task-actions">
        {isOpen && (
          <form action={formAction} className="planner-task-action-form">
            <input type="hidden" name="title" value={task.title} />
            <input type="hidden" name="description" value={task.description ?? ""} />
            <input type="hidden" name="status" value={task.status} />
            <input type="hidden" name="dueOn" value={dueDate} />
            <input type="hidden" name="priority" value={task.priority} />
            <button
              className="planner-task-action complete"
              name="quickAction"
              value="complete"
              disabled={isPending}
              title="Marcar como hecha"
            >
              <IconCheck size={13} />
              <span>Hecha</span>
            </button>
            <button
              className="planner-task-action"
              name="quickAction"
              value="postpone"
              disabled={isPending || !dueDate}
              title={dueDate ? "Aplazar un día" : "Agrega una fecha para aplazar"}
            >
              <IconClock size={13} />
              <span>+1 día</span>
            </button>
            <button
              className="planner-task-action cancel"
              name="quickAction"
              value="cancel"
              disabled={isPending}
              title="Cancelar tarea"
            >
              <IconClose size={13} />
            </button>
          </form>
        )}
        <Modal
          buttonLabel="Editar"
          title="Editar tarea"
          subtitle="Actualiza los detalles, estado o fecha límite."
          buttonClassName="planner-task-action edit"
          icon={<IconEdit size={13} />}
          size="sm"
        >
          <PersonalTaskEditForm task={task} />
        </Modal>
      </div>
      <FormError state={state} />
    </article>
  );
}

function PersonalTaskEditForm({ task }: { task: PersonalTaskCardData }) {
  const action = updatePersonalTask.bind(null, task.id);
  const [state, formAction, isPending] = useToastActionState(action, initialState, {
    successTitle: "Cambios guardados",
  });
  const [priority, setPriority] = useState<"low" | "normal" | "high">(
    task.priority === "high" || task.priority === "low" ? task.priority : "normal",
  );

  return (
    <form action={formAction} className="p-form">
      <label className="p-field">
        <span>Título</span>
        <input name="title" defaultValue={task.title} maxLength={160} required />
      </label>
      <label className="p-field">
        <span>Descripción</span>
        <textarea name="description" defaultValue={task.description ?? ""} maxLength={1500} rows={3} />
      </label>
      <div className="p-field-row">
        <label className="p-field">
          <span>Fecha límite</span>
          <input name="dueOn" type="date" defaultValue={task.due_at?.slice(0, 10) ?? ""} />
        </label>
        <label className="p-field">
          <span>Estado</span>
          <select name="status" defaultValue={task.status}>
            <option value="todo">Pendiente</option>
            <option value="in_progress">En curso</option>
            <option value="done">Completada</option>
            <option value="cancelled">Cancelada</option>
          </select>
        </label>
      </div>
      <div className="p-field">
        <span>Prioridad</span>
        <input type="hidden" name="priority" value={priority} />
        <SegmentedChoice
          ariaLabel="Prioridad"
          options={priorityOptions}
          value={priority}
          onChange={setPriority}
        />
      </div>
      <FormError state={state} />
      <FormActions isPending={isPending} submitLabel="Guardar cambios" />
    </form>
  );
}
