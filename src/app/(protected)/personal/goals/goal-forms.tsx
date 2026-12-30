"use client";

import { useState } from "react";
import { useToastActionState } from "@/components/toast-provider";
import { FormActions, FormError, SegmentedChoice } from "@/components/form-controls";
import { IconCheck } from "@/components/icons";
import { addGoalSaving, createPersonalGoal, toggleGoalChecklistItem, type GoalActionState } from "./actions";

const initialState: GoalActionState = { status: "idle", message: "" };
const goalTypes = [
  { value: "checklist" as const, label: "Checklist" },
  { value: "financial" as const, label: "Ahorro" },
];

export function GoalCreateForm() {
  const [state, formAction, isPending] = useToastActionState(createPersonalGoal, initialState, { successTitle: "Meta creada" });
  const [type, setType] = useState<"checklist" | "financial">("checklist");
  return (
    <form action={formAction} className="p-form">
      <label className="p-field"><span>Nombre</span><input name="title" maxLength={160} placeholder="Ej. Comprar una moto" required autoFocus /></label>
      <label className="p-field"><span>Descripción (opcional)</span><textarea name="description" maxLength={1200} rows={3} placeholder="¿Qué quieres lograr?" /></label>
      <div className="p-field"><span>Tipo de meta</span><input type="hidden" name="goalType" value={type} /><SegmentedChoice ariaLabel="Tipo de meta" options={goalTypes} value={type} onChange={setType} /></div>
      <label className="p-field"><span>Fecha objetivo (opcional)</span><input name="targetDate" type="date" /></label>
      {type === "financial" ? (
        <label className="p-field"><span>Monto objetivo</span><input name="targetAmount" inputMode="decimal" placeholder="15000000" required /></label>
      ) : (
        <label className="p-field"><span>Pasos del checklist (uno por línea)</span><textarea name="checklistItems" rows={5} placeholder={'Investigar opciones\nComparar precios\nDefinir fecha'} /></label>
      )}
      <FormError state={state} />
      <FormActions isPending={isPending} submitLabel="Crear meta" pendingLabel="Creando..." />
    </form>
  );
}

export function ChecklistItemToggle({ itemId, completed }: { itemId: string; completed: boolean }) {
  const action = toggleGoalChecklistItem.bind(null, itemId);
  const [state, formAction, isPending] = useToastActionState(action, initialState, { closeOnSuccess: false });
  return <form action={formAction}><input type="hidden" name="completed" value={String(!completed)} /><button className={`goal-check-button ${completed ? "checked" : ""}`} type="submit" disabled={isPending} aria-label={completed ? "Reabrir paso" : "Completar paso"}>{completed ? <IconCheck size={14} /> : <span />}</button><span className="sr-only">{state.message}</span></form>;
}

type Wallet = { id: string; name: string; currency_code: string };
export function GoalSavingForm({ goalId, wallets, today }: { goalId: string; wallets: Wallet[]; today: string }) {
  const action = addGoalSaving.bind(null, goalId);
  const [state, formAction, isPending] = useToastActionState(action, initialState, { successTitle: "Ahorro actualizado" });
  return (
    <form action={formAction} className="p-form goal-saving-form">
      <label className="p-field"><span>Billetera</span><select name="financialAccountId" required defaultValue=""><option value="" disabled>Selecciona una billetera</option>{wallets.map((wallet) => <option key={wallet.id} value={wallet.id}>{wallet.name} · {wallet.currency_code}</option>)}</select></label>
      <div className="p-field-row"><label className="p-field"><span>Aporte</span><input name="amount" inputMode="decimal" placeholder="500000" required /></label><label className="p-field"><span>Fecha</span><input name="occurredOn" type="date" defaultValue={today} required /></label></div>
      <label className="p-field"><span>Nota (opcional)</span><input name="note" maxLength={500} placeholder="Aporte mensual" /></label>
      <FormError state={state} /><FormActions isPending={isPending} submitLabel="Agregar al ahorro" pendingLabel="Guardando..." />
    </form>
  );
}
