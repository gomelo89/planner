"use client";
import { useToastActionState } from "@/components/toast-provider";

import {
  createBusinessTask,
  updateBusinessTaskStatus,
  type BusinessTaskActionState,
} from "./actions";

const initialState: BusinessTaskActionState = {
  status: "idle",
  message: "",
};

function ActionMessage({ state }: { state: BusinessTaskActionState }) {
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

export function BusinessTaskCreateForm({
  businessId,
  members,
}: {
  businessId: string;
  members: { id: string; label: string }[];
}) {
  const action = createBusinessTask.bind(null, businessId);
  const [state, formAction, isPending] = useToastActionState(action, initialState);

  return (
    <form action={formAction} className="mt-5 space-y-4">
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Título</span>
        <input
          className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm"
          maxLength={160}
          name="title"
          required
        />
      </label>
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Descripción</span>
        <textarea
          className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm"
          maxLength={1500}
          name="description"
          rows={3}
        />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">Asignar a</span>
          <select
            className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm"
            defaultValue=""
            name="assigneeMembershipId"
          >
            <option value="">Sin asignar</option>
            {members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">Fecha límite</span>
          <input
            className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm"
            name="dueOn"
            type="date"
          />
        </label>
      </div>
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
  const [state, formAction, isPending] = useToastActionState(action, initialState);

  return (
    <form action={formAction} className="flex flex-wrap items-center gap-2">
      <select
        className="rounded-lg border border-[#dce4da] bg-white px-3 py-2 text-sm"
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
        className="rounded-lg border border-[#dce4da] bg-white px-3 py-2 text-sm"
        defaultValue={priority}
        name="priority"
      >
        <option value="low">Baja</option>
        <option value="normal">Normal</option>
        <option value="high">Alta</option>
      </select>
      <button
        className="rounded-lg border border-[#cbd9cb] px-3 py-2 text-sm font-semibold text-[#214b37] disabled:opacity-60"
        disabled={isPending}
        type="submit"
      >
        {isPending ? "Guardando..." : "Actualizar"}
      </button>
      <ActionMessage state={state} />
    </form>
  );
}
