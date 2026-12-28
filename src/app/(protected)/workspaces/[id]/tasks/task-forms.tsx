"use client";

import { useState } from "react";
import { useToastActionState } from "@/components/toast-provider";
import { FormActions, FormError, SegmentedChoice } from "@/components/form-controls";
import {
  createHouseholdTask,
  updateHouseholdTaskStatus,
  type TaskActionState,
} from "./actions";

const initialState: TaskActionState = {
  status: "idle",
  message: "",
};

type MemberOption = {
  id: string;
  label: string;
};

const priorityOptions = [
  { value: "low" as const, label: "Baja" },
  { value: "normal" as const, label: "Normal" },
  { value: "high" as const, label: "Alta" },
];

export function TaskCreateForm({
  workspaceId,
  members,
}: {
  workspaceId: string;
  members: MemberOption[];
}) {
  const action = createHouseholdTask.bind(null, workspaceId);
  const [state, formAction, isPending] = useToastActionState(action, initialState, {
    successTitle: "Tarea creada",
  });
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
  const [priority, setPriority] = useState<"low" | "normal" | "high">("normal");
  const allMembersSelected = members.length > 0 && assigneeIds.length === members.length;

  function toggleMember(memberId: string) {
    setAssigneeIds((current) =>
      current.includes(memberId)
        ? current.filter((id) => id !== memberId)
        : [...current, memberId],
    );
  }

  return (
    <form action={formAction} className="p-form">
      <label className="p-field">
        <span>Título</span>
        <input
          maxLength={160}
          name="title"
          placeholder="Ej. Comprar alimentos"
          required
          autoFocus
        />
      </label>
      <label className="p-field">
        <span>Descripción (opcional)</span>
        <textarea
          maxLength={1500}
          name="description"
          placeholder="Agrega detalles para el hogar"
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
      <fieldset className="task-assignee-picker">
        <legend>Asignar a (opcional)</legend>
        <label className="task-assignee-option all">
          <input
            type="checkbox"
            checked={allMembersSelected}
            disabled={members.length === 0}
            onChange={() =>
              setAssigneeIds(allMembersSelected ? [] : members.map((member) => member.id))
            }
          />
          <span>Todo el hogar</span>
        </label>
        <div className="task-assignee-options">
          {members.map((member) => (
            <label key={member.id} className="task-assignee-option">
              <input
                type="checkbox"
                checked={assigneeIds.includes(member.id)}
                onChange={() => toggleMember(member.id)}
              />
              <span>{member.label}</span>
            </label>
          ))}
          {members.length === 0 && (
            <span className="task-assignee-help">No hay miembros activos.</span>
          )}
        </div>
        <span className="task-assignee-help">
          {assigneeIds.length === 0
            ? "Sin asignar."
            : `${assigneeIds.length} persona(s) seleccionada(s).`}
        </span>
        {assigneeIds.map((memberId) => (
          <input key={memberId} type="hidden" name="assigneeMembershipIds" value={memberId} />
        ))}
      </fieldset>
      <FormError state={state} />
      <FormActions isPending={isPending} submitLabel="Crear tarea" pendingLabel="Creando..." />
    </form>
  );
}

export function TaskStatusForm({
  workspaceId,
  taskId,
  status,
  priority = "normal",
}: {
  workspaceId: string;
  taskId: string;
  status: string;
  priority?: string;
}) {
  const action = updateHouseholdTaskStatus.bind(null, workspaceId);
  const [state, formAction, isPending] = useToastActionState(action, initialState, {
    successTitle: "Tarea actualizada",
  });
  const [selectedPriority, setSelectedPriority] = useState<"low" | "normal" | "high">(
    priority === "high" || priority === "low" ? priority : "normal",
  );

  return (
    <form action={formAction} className="p-form">
      <input name="taskId" type="hidden" value={taskId} />
      <label className="p-field">
        <span>Estado</span>
        <select defaultValue={status} name="status">
          <option value="todo">Pendiente</option>
          <option value="in_progress">En curso</option>
          <option value="done">Completada</option>
          <option value="cancelled">Cancelada</option>
        </select>
      </label>
      <div className="p-field">
        <span>Prioridad</span>
        <input type="hidden" name="priority" value={selectedPriority} />
        <SegmentedChoice
          ariaLabel="Prioridad"
          options={priorityOptions}
          value={selectedPriority}
          onChange={setSelectedPriority}
        />
      </div>
      <FormError state={state} />
      <FormActions isPending={isPending} submitLabel="Guardar cambios" />
    </form>
  );
}
