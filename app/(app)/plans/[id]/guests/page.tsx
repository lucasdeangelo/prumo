import { deleteGuestAction, guestStatusAction } from "@/app/(app)/plans/actions";
import { openPlanning } from "@/app/(app)/plans/load";
import { ArrangeArea, ArrangeList } from "@/components/app/arrange";
import { PageHeader } from "@/components/app/bits";
import { AddRow } from "@/components/app/planning-attach";
import { emptyBox, listBox } from "@/components/app/planning-bits";
import { GuestForm } from "@/components/app/planning-forms";
import { TapForm, TapOption, TapRemove } from "@/components/app/tap";
import { guestCounts } from "@/lib/domain/planning";

export const metadata = { title: "Convidados · Prumo" };

const ANSWERS = [["pending", "Sem resposta"], ["yes", "Vem"], ["no", "Não vem"]] as const;

export default async function PlanningGuestsPage({ params }: { params: Promise<{ id: string }> }) {
  const { planning } = await openPlanning((await params).id);
  const counts = guestCounts(planning.guests);
  return (
    <div className="grid gap-5">
      <PageHeader title="Convidados" subtitle={`${planning.name} · ${counts.yes} de ${counts.total} ${counts.yes === 1 ? "confirmado" : "confirmados"}`} back={`/plans/${planning.id}`} />
      {planning.guests.length > 0 ? (
        <ArrangeArea of="guests" planningId={planning.id}>
          <ArrangeList
            className={listBox}
            rows={planning.guests.map((g) => ({
              id: g.id,
              title: g.name,
              zone: "",
              node: (
                <div className="grid gap-1.5">
                  <div className="flex min-h-11 items-center gap-2">
                    <span className="min-w-0 flex-1 text-[15px] font-medium">
                      {g.name}
                      {g.people > 1 ? <span className="font-normal text-muted-foreground"> · {g.people} pessoas</span> : null}
                    </span>
                    <TapRemove action={deleteGuestAction} id={g.id} label={`Tirar ${g.name} da lista`} className="-mr-3 group-data-[arranging]/arrange:hidden" />
                  </div>
                  {/* While arranging, only the answer given: there is no room for the three. */}
                  <TapForm action={guestStatusAction} fields={{ id: g.id }} aria-label={`Resposta de ${g.name}`} className="flex flex-wrap gap-1.5">
                    {ANSWERS.map(([status, label]) => (
                      <TapOption key={status} name="status" value={status} current={g.status} className="min-h-11 rounded-full border px-3.5 text-[13px] font-medium group-data-[arranging]/arrange:aria-[pressed=false]:hidden" on="border-foreground bg-foreground text-background" off="border-border bg-card hover:border-foreground">{label}</TapOption>
                    ))}
                  </TapForm>
                </div>
              ),
            }))}
          />
        </ArrangeArea>
      ) : <p className={emptyBox}>Ninguém na lista ainda. Uma linha pode valer por uma família inteira.</p>}
      <AddRow label="Adicionar convidado" open={planning.guests.length === 0}><GuestForm planningId={planning.id} /></AddRow>
    </div>
  );
}
