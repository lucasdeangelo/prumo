import { PageHeader } from "@/components/app/bits";
import { ListForm } from "@/components/app/purchase-forms";
import { requireUser } from "@/lib/auth/session";
import { linkTargets, purchaseCtx } from "@/lib/application/purchases";
import { currentSpace } from "@/lib/space";

export const metadata = { title: "Nova lista · Prumo" };

export default async function NewListPage({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const { tipo } = await searchParams;
  const kind = tipo === "diversa" ? "diverse" : "market";
  const { user } = await requireUser();
  const ctx = await purchaseCtx(user.id, await currentSpace());
  const plans = await linkTargets(ctx, ["fixed", "weekly"]);
  return (
    <div className="grid gap-4">
      <PageHeader title={kind === "market" ? "Lista de mercado" : "Lista diversa"} back="/purchases/lists" />
      <ListForm kind={kind} partnerName={ctx.household?.partner?.name ?? null} defaultSpace={ctx.space} plans={plans.map((p) => ({ id: p.id, name: p.name }))} />
    </div>
  );
}
