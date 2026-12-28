"use client";

import { useState } from "react";
import { useToastActionState } from "@/components/toast-provider";
import { FormActions, FormError, SegmentedChoice } from "@/components/form-controls";
import {
  createBusinessTask,
  updateBusinessTaskStatus,
  type BusinessTaskActionState,
} from "./actions";

const initialState: BusinessTaskActionState = {
  status: "idle",
  message: "",
};

const priorityOptions = [
  { value: "low" as const, label: "Baja" },
  { value: "normal" as const, label: "Normal" },
  { value: "high" as const, label: "Alta" },
];

export function BusinessTaskCreateForm({
  businessId,
  members,
}: {
  businessId: string;
  members: { id: string; label: string }[];
}) {
  const action = createBusinessTask.bind(null, businessId);
  const [state, formAction, isPending] = useToastActionState(action, initialState, {
    successTitle: "Tarea creada",
  });
  const [priority, setPriority] = useState<"low" | "normal" | "high">("normal");

  return (
    <form action={formAction} className="p-form">
      <label className="p-field">
        <span>Título</span>
        <input maxLength={160} name="title" placeholder="Ej. Revisar inventario" required autoFocus />
      </label>
      <label className="p-field">
        <span>Descripción (opcional)</span>
        <textarea maxLength={1500} name="description" rows={3} placeholder="Detalles operativos..." />
      </label>
      <div className="p-field-row">
        <label className="p-field">
          <span>Asignar a</span>
          <select defaultValue="" name="assigneeMembershipId">
            <option value="">Sin asignar</option>
            {members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.label}
              </option>
            ))}
          </select>
        </label>
        <label className="p-field">
          <span>Fecha límite</span>
          <input name="dueOn" type="date" />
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
      <FormActions isPending={isPending} submitLabel="Crear tarea" pendingLabel="Creando..." />
    </form>
  );
}

export function BusinessTaskStatusForm({
  businessId,
  taskId,
  status,
  priority = "normal",
}: {
  businessId: string;
  taskId: string;
  status: string;
  priority?: string;
}) {
  const action = updateBusinessTaskStatus.bind(null, businessId, taskId);
  const [state, formAction, isPending] = useToastActionState(action, initialState, {
    successTitle: "Tarea actualizada",
  });
  const [selectedPriority, setSelectedPriority] = useState<"low" | "normal" | "high">(
    priority === "high" || priority === "low" ? priority : "normal",
  );

  return (
    <form action={formAction} className="p-form">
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
