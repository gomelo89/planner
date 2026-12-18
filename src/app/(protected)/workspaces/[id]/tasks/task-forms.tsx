"use client";
import { useToastActionState } from "@/components/toast-provider";
import { useState } from "react";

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

type TaskCreateFormProps = {
  workspaceId: string;
  members: MemberOption[];
};

const fieldClassName =
  "mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm outline-none transition focus:border-[#568463] focus:ring-4 focus:ring-[#eaf1eb]";

function ActionMessage({ state }: { state: TaskActionState }) {
  if (!state.message) {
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

export function TaskCreateForm({ workspaceId, members }: TaskCreateFormProps) {
  const action = createHouseholdTask.bind(null, workspaceId);
  const [state, formAction, isPending] = useToastActionState(action, initialState);
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
  const allMembersSelected = members.length > 0 && assigneeIds.length === members.length;

  function toggleMember(memberId: string) {
    setAssigneeIds((current) =>
      current.includes(memberId)
        ? current.filter((id) => id !== memberId)
        : [...current, memberId],
    );
  }

  return (
    <form action={formAction} className="mt-5 space-y-4">
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Título</span>
        <input
          className={fieldClassName}
          maxLength={160}
          name="title"
          placeholder="Por ejemplo, comprar alimentos"
          required
        />
      </label>
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Descripción (opcional)</span>
        <textarea
          className={fieldClassName}
          maxLength={1500}
          name="description"
          placeholder="Agrega detalles para las personas del hogar"
          rows={3}
        />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <fieldset className="task-assignee-picker">
          <legend>Asignar a (opcional)</legend>
          <label className="task-assignee-option all">
            <input
              type="checkbox"
              checked={allMembersSelected}
              disabled={members.length === 0}
              onChange={() => setAssigneeIds(allMembersSelected ? [] : members.map((member) => member.id))}
            />
            <span>Todas las personas</span>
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
            {members.length === 0 && <span className="task-assignee-help">No hay miembros activos para asignar.</span>}
          </div>
          <span className="task-assignee-help">
            {assigneeIds.length === 0 ? "Sin selección, quedará sin asignar." : `Asignada a ${assigneeIds.length} persona(s).`}
          </span>
          {assigneeIds.map((memberId) => (
            <input key={memberId} type="hidden" name="assigneeMembershipIds" value={memberId} />
          ))}
        </fieldset>
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">Fecha límite (opcional)</span>
          <input className={fieldClassName} name="dueOn" type="date" />
        </label>
      </div>
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Prioridad</span>
        <select className={fieldClassName} defaultValue="normal" name="priority">
          <option value="low">Baja</option>
          <option value="normal">Normal</option>
          <option value="high">Alta</option>
        </select>
      </label>
      <ActionMessage state={state} />
      <button
        className="rounded-xl bg-[#193f30] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#24533d] disabled:cursor-not-allowed disabled:opacity-60"
        disabled={isPending}
        type="submit"
      >
        {isPending ? "Creando..." : "Crear tarea"}
      </button>
    </form>
  );
}

type TaskStatusFormProps = {
  workspaceId: string;
  taskId: string;
  status: string;
  priority?: string;
};

export function TaskStatusForm({ workspaceId, taskId, status, priority = "normal" }: TaskStatusFormProps) {
  const action = updateHouseholdTaskStatus.bind(null, workspaceId);
  const [state, formAction, isPending] = useToastActionState(action, initialState);

  return (
    <form action={formAction} className="flex flex-wrap items-center gap-2">
      <input name="taskId" type="hidden" value={taskId} />
      <select
        aria-label="Estado de la tarea"
        className="rounded-lg border border-[#dce4da] bg-white px-3 py-2 text-sm text-[#405247]"
        defaultValue={status}
        name="status"
      >
        <option value="todo">Pendiente</option>
        <option value="in_progress">En curso</option>
        <option value="done">Completada</option>
        <option value="cancelled">Cancelada</option>
      </select>
      <select
        aria-label="Prioridad de la tarea"
        className="rounded-lg border border-[#dce4da] bg-white px-3 py-2 text-sm text-[#405247]"
        defaultValue={priority}
        name="priority"
      >
        <option value="low">Baja</option>
        <option value="normal">Normal</option>
        <option value="high">Alta</option>
      </select>
      <button
        className="rounded-lg border border-[#cbd9cb] px-3 py-2 text-sm font-semibold text-[#214b37] hover:bg-[#eff4ef] disabled:opacity-60"
        disabled={isPending}
        type="submit"
      >
        {isPending ? "Guardando..." : "Actualizar"}
      </button>
      <ActionMessage state={state} />
    </form>
  );
}
