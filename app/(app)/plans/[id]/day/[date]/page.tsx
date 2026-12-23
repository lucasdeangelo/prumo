import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { openDayAction } from "@/app/(app)/plans/actions";
import { openPlanning } from "@/app/(app)/plans/load";
import { RouteIcon } from "@/components/app/icons";
import { KIND_TINT, RouteSketch } from "@/components/app/planning-art";
import { AddRow } from "@/components/app/planning-attach";
import { DayTile, emptyBox } from "@/components/app/planning-bits";
import { stopsCost, TagHeader } from "@/components/app/planning-detail";
import { DayForm } from "@/components/app/planning-forms";
import { DayMeta, Timeline } from "@/components/app/planning-timeline";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { addDays, formatDayLabel, isIsoDate } from "@/lib/domain/dates";
import { mapRouteUrl, mapSearchUrl, planningDays } from "@/lib/domain/planning";
import { cn } from "@/lib/utils";

export const metadata = { title: "Roteiro · Prumo" };

export default async function PlanningDayPage({ params }: { params: Promise<{ id: string; date: string }> }) {
  const { id, date } = await params;
  if (!isIsoDate(date)) notFound();
  const { planning } = await openPlanning(id);
  // The same reach the server accepts when saving a stop.
  const min = addDays(planning.starts_on, -30);
  const max = addDays(planning.ends_on, 30);
  if (date < min || date > max) notFound();

  const days = planningDays(planning.starts_on, planning.ends_on, [...planning.stops.map((s) => s.day), date]);
  const stops = planning.stops.filter((s) => s.day === date);
  const info = planning.days.find((d) => d.day === date);
  const cost = stopsCost(stops);
  const addresses = stops.flatMap((s) => (s.address ? [s.address] : []));
  const route = mapRouteUrl(addresses) ?? (addresses[0] ? mapSearchUrl(addresses[0]) : null);
  const base = `/plans/${planning.id}`;
  const noun = { trip: "da viagem", event: "do evento", party: "da festa" }[planning.kind];

  return (
    <div className="grid gap-4">
      <TagHeader
        back={base}
        tag={(
          <span className={cn("inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium", KIND_TINT[planning.kind])}>
            <RouteIcon className="size-3 shrink-0" strokeWidth={1.8} /><span className="truncate">Roteiro · {planning.name}</span>
          </span>
        )}
      />
      {days.length > 1 ? (
        <nav aria-label={`Dias ${noun}`} className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
          {days.map((day) => (
            <Link key={day} href={`${base}/day/${day}`} aria-label={formatDayLabel(day)} aria-current={day === date ? "date" : undefined} className="shrink-0 rounded-[12px] no-underline">
              <DayTile date={day} active={day === date} className={cn("size-[58px]", day !== date && "border border-border bg-card text-foreground")} />
            </Link>
          ))}
        </nav>
      ) : null}

      <div className="grid gap-1">
        <h1 className="text-2xl font-medium leading-tight tracking-[-0.02em]">{info?.title ?? formatDayLabel(date)}</h1>
        <DayMeta stops={stops} note={info?.note ?? null} cents={cost.cents} estimated={cost.estimated} />
      </div>

      {route ? (
        <a href={route} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-2xl border border-border bg-card no-underline">
          <RouteSketch stops={addresses.length} />
          <span className="flex min-h-11 items-center justify-between px-3.5 text-[13px] font-medium text-primary">
            {addresses.length > 1 ? "Abrir rota no mapa" : "Abrir no mapa"}<ChevronRight aria-hidden="true" className="size-4" strokeWidth={1.8} />
          </span>
        </a>
      ) : null}

      {stops.length > 0 ? <Timeline planning={planning} stops={stops} /> : <p className={emptyBox}>Nada marcado para {formatDayLabel(date)}. Comece por um horário e um lugar.</p>}

      <Link href={`${base}/stops/new?dia=${date}`} className={buttonVariants({ variant: stops.length > 0 ? "outline" : "default", className: cn("no-underline", stops.length === 0 && "hover:text-primary-foreground") })}>Adicionar parada</Link>
      <AddRow label={info?.title || info?.note ? "Editar título do dia" : "Dar um título ao dia"}>
        <DayForm key={date} planningId={planning.id} day={date} title={info?.title ?? null} note={info?.note ?? null} />
      </AddRow>
      <AddRow label="Ir para outra data">
        <form action={openDayAction} className="flex items-end gap-3">
          <input type="hidden" name="planning" value={planning.id} />
          <label className="grid min-w-0 flex-1 gap-1.5 text-sm font-medium">Data<Input type="date" name="day" required min={min} max={max} defaultValue={date} /></label>
          <button type="submit" className={buttonVariants({ variant: "secondary" })}>Abrir</button>
        </form>
      </AddRow>
      <p className="text-center text-[12px] text-muted-foreground">Cada parada pode ter horário, endereço, links, fotos e custo. O custo entra no orçamento {noun}.</p>
    </div>
  );
}
