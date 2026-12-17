import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { InvestmentForm } from "./investment-form";
import { Modal } from "@/components/modal";

export default function PersonalInvestmentsPage() {
  return (
    <Suspense fallback={<main className="grid min-h-screen place-items-center bg-[#f4f6f2]">Cargando inversiones...</main>}>
      <PersonalInvestments />
    </Suspense>
  );
}

async function PersonalInvestments() {
  const user = await requireUser();
  const supabase = await createClient();
  const { data: account, error: accountError } = await supabase
    .from("personal_accounts")
    .select("id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (accountError) throw accountError;
  if (!account) throw new Error("No se encontró la cuenta personal.");

  const [walletsResult, membershipsResult, movementsResult] = await Promise.all([
    supabase
      .from("financial_accounts")
      .select("id, name, currency_code")
      .eq("personal_account_id", account.id)
      .order("name", { ascending: true }),
    supabase
      .from("workspace_memberships")
      .select("workspace_id")
      .eq("user_id", user.id)
      .eq("status", "active"),
    supabase
      .from("business_capital_movements")
      .select(
        "id, workspace_id, kind, amount, currency_code, occurred_on, note",
      )
      .eq("personal_account_id", account.id)
      .eq("status", "active")
      .order("occurred_on", { ascending: false }),
  ]);
  if (walletsResult.error) throw walletsResult.error;
  if (membershipsResult.error) throw membershipsResult.error;
  if (movementsResult.error) throw movementsResult.error;

  const memberships = membershipsResult.data ?? [];
  const businessIds = [...new Set(memberships.map((membership) => membership.workspace_id))];
  const { data: businesses, error: businessesError } =
    businessIds.length > 0
      ? await supabase
          .from("workspaces")
          .select("id, name, kind, default_currency")
          .in("id", businessIds)
          .eq("kind", "business")
          .order("name", { ascending: true })
      : { data: [], error: null };
  if (businessesError) throw businessesError;

  const wallets = (walletsResult.data ?? []).map((wallet) => ({
    id: wallet.id,
    name: wallet.name,
    currency: wallet.currency_code,
  }));
  const businessOptions = (businesses ?? []).map((business) => ({
    id: business.id,
    name: business.name,
    currency: business.default_currency,
  }));
  const movementItems = movementsResult.data ?? [];
  const businessNames = new Map(
    (businesses ?? []).map((business) => [business.id, business.name]),
  );
  const today = new Date().toISOString().slice(0, 10);

  return (
    <main>
      <div>
        <Link href="/personal/finance" className="text-sm font-medium text-[#477052] hover:underline">
          ← Volver a mis finanzas
        </Link>
        <header className="mt-5">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#758279]">
            Espacio personal
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">Aportes y retiros</h1>
          <p className="mt-2 text-sm leading-6 text-[#68776d]">
            Invierte capital desde una billetera personal y consulta los movimientos vinculados
            con tus emprendimientos.
          </p>
        </header>

        <nav className="basic-subnav" aria-label="Acciones de capital personal">
          <Modal
            buttonLabel="Invertir capital"
            title="Aportar capital a un emprendimiento"
            buttonClassName="basic-button basic-button-primary"
          >
            <InvestmentForm wallets={wallets} businesses={businessOptions} today={today} />
          </Modal>
        </nav>

        <section className="mt-5 rounded-2xl border border-[#e3e9e1] bg-white p-5 sm:p-6">
          <h2 className="text-lg font-semibold">Historial de capital</h2>
          <div className="mt-4 divide-y divide-[#edf0ec]">
            {movementItems.map((movement) => (
              <article key={movement.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div>
                  <p className="text-sm font-medium text-[#405247]">
                    {movement.kind === "capital_investment"
                      ? "Aporte de capital"
                      : "Retiro de utilidades"}{" "}
                    · {businessNames.get(movement.workspace_id) ?? "Emprendimiento"}
                  </p>
                  <p className="mt-1 text-xs text-[#7a877e]">
                    {movement.occurred_on}
                    {movement.note ? ` · ${movement.note}` : ""}
                  </p>
                </div>
                <p
                  className={`font-semibold ${
                    movement.kind === "capital_investment"
                      ? "text-[#8a5148]"
                      : "text-[#477052]"
                  }`}
                >
                  {movement.kind === "capital_investment" ? "-" : "+"}
                  {new Intl.NumberFormat("es-CO", {
                    style: "currency",
                    currency: movement.currency_code,
                    maximumFractionDigits: 2,
                  }).format(Number(movement.amount))}
                </p>
              </article>
            ))}
            {movementItems.length === 0 && (
              <p className="py-5 text-sm text-[#7a877e]">
                Todavía no hay aportes ni retiros registrados.
              </p>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
