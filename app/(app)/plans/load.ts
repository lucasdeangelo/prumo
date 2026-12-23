import { notFound } from "next/navigation";

import { crewOf } from "@/components/app/planning-bits";
import { getPlanning } from "@/lib/application/planning";
import { purchaseCtx } from "@/lib/application/purchases";
import { DomainError } from "@/lib/application/transactions";
import { requireUser } from "@/lib/auth/session";
import { todayIn } from "@/lib/domain/dates";
import { currentSpace } from "@/lib/space";

/** What every screen inside a planning starts from; 404 when it is not of this person. */
export async function openPlanning(id: string) {
  const { user } = await requireUser();
  const ctx = await purchaseCtx(user.id, await currentSpace());
  const planning = await getPlanning(ctx, id).catch((error) => {
    if (error instanceof DomainError) notFound();
    throw error;
  });
  return { user, ctx, planning, crew: crewOf(ctx, planning.space), today: todayIn() };
}
