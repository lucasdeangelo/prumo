import { deletePlanningAction, planningStatusAction } from "@/app/(app)/plans/actions";
import { openPlanning } from "@/app/(app)/plans/load";
import { PageHeader } from "@/components/app/bits";
import { ConfirmDelete } from "@/components/app/planning-form";
import { EditPlanningForm } from "@/components/app/planning-forms";
import { buttonVariants } from "@/components/ui/button";
import { goalsOverview } from "@/lib/application/couple-data";
import { linkableLists } from "@/lib/application/planning";

export const metadata = { title: "Editar planejamento · Prumo" };

export default async function EditPlanningPage({ params }: { params: Promise<{ id: string }> }) {
  const { user, ctx, planning, today } = await openPlanning((await params).id);
  const [goals, lists] = await Promise.all([
    ctx.household ? goalsOverview(ctx.household.id, today, planning.space === "nosso" ? {} : { ownerId: user.id }) : [],
    linkableLists(ctx, planning.space),
  ]);
  const done = planning.status === "done";
  return (
    <div className="grid gap-6">
      <PageHeader title="Editar planejamento" subtitle={planning.name} back={`/plans/${planning.id}`} />
      <EditPlanningForm planning={planning} goals={goals.map((g) => ({ id: g.id, name: g.name }))} lists={lists.map((l) => ({ id: l.id, name: l.name }))} />
      <section className="grid gap-2 border-t border-border pt-5">
        <form action={planningStatusAction}>
          <input type="hidden" name="id" value={planning.id} />
          <input type="hidden" name="status" value={done ? "active" : "done"} />
          <button type="submit" className={buttonVariants({ variant: "outline", className: "w-full" })}>{done ? "Reabrir planejamento" : "Concluir planejamento"}</button>
        </form>
        <ConfirmDelete
          action={deletePlanningAction}
          hidden={{ id: planning.id }}
          label="Apagar planejamento"
          question={`Apagar “${planning.name}” com o roteiro, o checklist e os arquivos? Não dá para desfazer.${planning.goal_id ? " A meta continua em Metas." : ""}`}
        />
      </section>
    </div>
  );
}
