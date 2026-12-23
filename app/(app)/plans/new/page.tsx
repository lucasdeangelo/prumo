import Link from "next/link";

import { NewPlanningForm } from "@/components/app/planning-new-form";
import { purchaseCtx } from "@/lib/application/purchases";
import { requireUser } from "@/lib/auth/session";
import { todayIn } from "@/lib/domain/dates";
import { currentSpace } from "@/lib/space";

export const metadata = { title: "Novo planejamento · Prumo" };

export default async function NewPlanningPage() {
  const { user } = await requireUser();
  const ctx = await purchaseCtx(user.id, await currentSpace());
  return (
    <div className="grid gap-5">
      <header className="flex min-h-11 items-center">
        <Link href="/plans" className="inline-flex min-h-11 w-20 items-center text-[15px] text-foreground no-underline">Cancelar</Link>
        <h1 className="min-w-0 flex-1 text-center text-base font-semibold">Novo planejamento</h1>
        <span className="w-20" />
      </header>
      <NewPlanningForm today={todayIn()} partnerName={ctx.household?.partner?.name ?? null} space={ctx.space} canSave={Boolean(ctx.household)} />
    </div>
  );
}
