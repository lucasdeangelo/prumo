import { PageHeader } from "@/components/app/bits";
import { PlanForm } from "@/components/app/purchase-forms";
import { requireUser } from "@/lib/auth/session";
import { purchaseCtx } from "@/lib/application/purchases";
import { todayIn } from "@/lib/domain/dates";
import { PLAN_KINDS, type PlanKind } from "@/lib/domain/purchases";
import { currentSpace } from "@/lib/space";

export const metadata = { title: "Novo plano · Prumo" };

type Search = { tipo?: string; link?: string; linkTitle?: string; linkPrice?: string; linkStore?: string; linkImage?: string };

export default async function NewPlanPage({ searchParams }: { searchParams: Promise<Search> }) {
  const search = await searchParams;
  const { user } = await requireUser();
  const ctx = await purchaseCtx(user.id, await currentSpace());
  const kind = PLAN_KINDS.includes(search.tipo as PlanKind) ? (search.tipo as PlanKind) : undefined;
  // Coming from "Salvar link → Novo plano": the link goes with the new plan.
  const link = search.link?.startsWith("http") && search.linkTitle
    ? {
        url: search.link,
        title: search.linkTitle.slice(0, 160),
        priceCents: Number.isSafeInteger(Number(search.linkPrice)) && Number(search.linkPrice) > 0 ? Number(search.linkPrice) : null,
        store: (search.linkStore ?? "").slice(0, 60),
        image: search.linkImage?.startsWith("https://") ? search.linkImage : null,
      }
    : null;
  return (
    <div className="grid gap-4">
      <PageHeader title="Novo plano" back="/purchases" />
      <PlanForm partnerName={ctx.household?.partner?.name ?? null} defaultSpace={ctx.space} today={todayIn()} defaults={{ kind: kind ?? (link ? "big" : undefined), link }} />
    </div>
  );
}
