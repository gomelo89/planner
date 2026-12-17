"use client";

import { useActionState } from "react";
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

export function PersonalTaskCreateForm() {
  const [state, formAction, isPending] = useActionState(createPersonalTask, initialState);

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

type PersonalTaskStatusFormProps = {
  taskId: string;
  status: string;
  dueOn: string | null;
  priority?: string;
};

export function PersonalTaskStatusForm({
  taskId,
  status,
  dueOn,
  priority = "normal",
}: PersonalTaskStatusFormProps) {
  const action = updatePersonalTask.bind(null, taskId);
  const [state, formAction, isPending] = useActionState(action, initialState);
  const dueDate = dueOn ? dueOn.slice(0, 10) : "";

  return (
    <form action={formAction} className="mt-4 border-t border-[#edf0ec] pt-3">
      <div className="flex flex-wrap items-end gap-2">
        <label className="block">
          <span className="text-xs font-medium text-[#68776d]">Estado</span>
          <select
            className="mt-1 rounded-lg border border-[#dce4da] bg-white px-3 py-2 text-sm"
            defaultValue={status}
            name="status"
          >
            <option value="todo">Pendiente</option>
            <option value="in_progress">En curso</option>
            <option value="done">Completada</option>
            <option value="cancelled">Cancelada</option>
          </select>
        </label>
        <label className="block">
          <span className="text-xs font-medium text-[#68776d]">Fecha límite</span>
          <input
            className="mt-1 rounded-lg border border-[#dce4da] bg-white px-3 py-2 text-sm"
            defaultValue={dueDate}
            name="dueOn"
            type="date"
          />
        </label>
        <label className="block">
          <span className="text-xs font-medium text-[#68776d]">Prioridad</span>
          <select
            className="mt-1 rounded-lg border border-[#dce4da] bg-white px-3 py-2 text-sm"
            defaultValue={priority}
            name="priority"
          >
            <option value="low">Baja</option>
            <option value="normal">Normal</option>
            <option value="high">Alta</option>
          </select>
        </label>
        <button
          className="rounded-lg border border-[#cbd9cb] px-3 py-2 text-sm font-semibold text-[#214b37] hover:bg-[#eff4ef] disabled:opacity-60"
          disabled={isPending}
          type="submit"
        >
          {isPending ? "Guardando..." : "Actualizar"}
        </button>
      </div>
      <div className="mt-2">
        <ActionMessage state={state} />
      </div>
    </form>
  );
}
