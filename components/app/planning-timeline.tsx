// The stops of a day, one card each, along a rail.
import Link from "next/link";

import { CheckIcon, LinkIcon, PlusIcon } from "@/components/app/icons";
import { Money } from "@/components/app/money";
import { AddressBox, CheckButton, Cost, Photo } from "@/components/app/planning-bits";
import type { PlanningFull, PlanningStop } from "@/lib/application/planning";
import { durationLabel, timeLabel } from "@/lib/domain/planning";
import { cn } from "@/lib/utils";

/** A stop somebody still has to choose: no address, link, note, cost or booking. */
const undecided = (stop: PlanningStop, links: number) => !stop.address && !stop.note && !stop.tip && !stop.reservation && !stop.cost_cents && links === 0;

export function StopCard({ planning, stop }: { planning: PlanningFull; stop: PlanningStop }) {
  const links = planning.links.filter((l) => l.stop_id === stop.id);
  const photos = planning.files.filter((f) => f.stop_id === stop.id && f.kind === "photo");
  const done = Boolean(stop.done_at);
  const open = !done && undecided(stop, links.length);
  const href = `/plans/${planning.id}/stops/${stop.id}`;
  const kind = [stop.category, stop.duration_min ? durationLabel(stop.duration_min) : null].filter(Boolean).join(" · ") || (open ? "Sem plano ainda" : "");
  return (
    <li className="relative pl-7">
      <span aria-hidden="true" className={cn("absolute left-[3px] top-5 size-3 rounded-full border-2", done ? "border-primary bg-primary" : open ? "border-dashed border-[#9aa096] bg-card" : "border-primary bg-card")} />
      <article className={cn("grid gap-2 rounded-2xl border bg-card p-3.5", open ? "border-dashed border-[#c9ccc6]" : "border-border")}>
        <div className="flex items-center gap-2">
          <CheckButton of="stop" id={stop.id} done={done} label={stop.title} />
          <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 text-[13px]">
            {stop.at_time ? <b className="tabular font-medium">{timeLabel(stop.at_time)}</b> : null}
            <span className="text-[12px] text-muted-foreground">{kind}</span>
          </span>
          {stop.cost_cents ? <Cost cents={stop.cost_cents} estimated={stop.estimated} className="text-[13px]" /> : null}
        </div>
        <Link href={href} className={cn("-my-1 flex min-h-9 items-center text-[16px] font-medium leading-snug text-foreground no-underline hover:text-primary", done && "text-[#6b6f68] line-through")}>
          {stop.title}
        </Link>
        {stop.address ? <AddressBox address={stop.address} /> : null}
        {photos.length > 0 ? (
          <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
            {photos.map((f) => <Photo key={f.id} file={f} className="h-[54px] w-[72px] rounded-[10px]" />)}
          </div>
        ) : null}
        {stop.reservation ? (
          <span className="inline-flex items-center gap-1 justify-self-start rounded-full bg-[#e4f0e9] px-2.5 py-1 text-[11px] font-medium text-[#1f5a3d]">
            <CheckIcon className="size-3" strokeWidth={2.4} />{stop.reservation}
          </span>
        ) : null}
        {stop.note ? <p className="whitespace-pre-line text-[12px] text-muted-foreground">{stop.note}</p> : null}
        {stop.tip ? <p className="text-[12px] text-warning">{stop.tip}</p> : null}
        {links.map((l) => (
          <a key={l.id} href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 min-w-0 items-center gap-1.5 justify-self-start text-[13px] font-medium text-primary no-underline">
            <LinkIcon className="size-4 shrink-0" strokeWidth={1.8} /><span className="truncate">{l.title}</span>
          </a>
        ))}
        {open ? (
          <Link href={`${href}#links`} className="inline-flex min-h-11 items-center gap-1.5 justify-self-start rounded-full border border-dashed border-[#c9ccc6] px-3.5 text-[13px] font-medium text-foreground no-underline hover:border-foreground hover:text-foreground">
            <PlusIcon className="size-4" strokeWidth={1.8} />Colar link de um lugar
          </Link>
        ) : null}
      </article>
    </li>
  );
}

export function Timeline({ planning, stops }: { planning: PlanningFull; stops: PlanningStop[] }) {
  return (
    <ol className="relative grid gap-3 before:absolute before:bottom-6 before:left-2 before:top-6 before:w-0.5 before:bg-border">
      {stops.map((s) => <StopCard key={s.id} planning={planning} stop={s} />)}
    </ol>
  );
}

export function DayMeta({ stops, note, cents, estimated }: { stops: PlanningStop[]; note: string | null; cents: number | null; estimated: boolean }) {
  const times = stops.flatMap((s) => (s.at_time ? [timeLabel(s.at_time)] : []));
  const span = times.length > 1 ? `${times[0]} às ${times[times.length - 1]}` : times[0];
  const parts = [stops.length > 0 ? `${stops.length} ${stops.length === 1 ? "parada" : "paradas"}` : "Sem paradas ainda", note, span].filter(Boolean);
  return (
    <p className="tabular text-[13px] text-muted-foreground">
      {parts.join(" · ")}
      {cents === null ? null : <> · {estimated ? "≈ " : ""}<Money cents={cents} /></>}
    </p>
  );
}
