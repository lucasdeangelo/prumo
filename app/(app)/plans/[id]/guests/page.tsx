import { deleteGuestAction, guestStatusAction } from "@/app/(app)/plans/actions";
import { openPlanning } from "@/app/(app)/plans/load";
import { PageHeader } from "@/components/app/bits";
import { AddRow, RemoveButton } from "@/components/app/planning-attach";
import { emptyBox, listBox } from "@/components/app/planning-bits";
import { GuestForm } from "@/components/app/planning-forms";
import { guestCounts } from "@/lib/domain/planning";
import { cn } from "@/lib/utils";

export const metadata = { title: "Convidados · Prumo" };

const ANSWERS = [["pending", "Sem resposta"], ["yes", "Vem"], ["no", "Não vem"]] as const;

export default async function PlanningGuestsPage({ params }: { params: Promise<{ id: string }> }) {
  const { planning } = await openPlanning((await params).id);
  const counts = guestCounts(planning.guests);
  return (
    <div className="grid gap-5">
      <PageHeader title="Convidados" subtitle={`${planning.name} · ${counts.yes} de ${counts.total} ${counts.yes === 1 ? "confirmado" : "confirmados"}`} back={`/plans/${planning.id}`} />
      {planning.guests.length > 0 ? (
        <ul className={listBox}>
          {planning.guests.map((g) => (
            <li key={g.id} className="grid gap-1.5 py-2.5 pl-4 pr-1">
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 text-[15px] font-medium">
                  {g.name}
                  {g.people > 1 ? <span className="font-normal text-muted-foreground"> · {g.people} pessoas</span> : null}
                </span>
                <RemoveButton action={deleteGuestAction} id={g.id} label={`Tirar ${g.name} da lista`} />
              </div>
              <div role="group" aria-label={`Resposta de ${g.name}`} className="flex flex-wrap gap-1.5 pb-1">
                {ANSWERS.map(([status, label]) => (
                  <form key={status} action={guestStatusAction}>
                    <input type="hidden" name="id" value={g.id} />
                    <input type="hidden" name="status" value={status} />
                    <button type="submit" aria-pressed={g.status === status} className={cn("min-h-11 rounded-full border px-3.5 text-[13px] font-medium", g.status === status ? "border-foreground bg-foreground text-background" : "border-border bg-card hover:border-foreground")}>{label}</button>
                  </form>
                ))}
              </div>
            </li>
          ))}
        </ul>
      ) : <p className={emptyBox}>Ninguém na lista ainda. Uma linha pode valer por uma família inteira.</p>}
      <AddRow label="Adicionar convidado" open={planning.guests.length === 0}><GuestForm planningId={planning.id} /></AddRow>
    </div>
  );
}
