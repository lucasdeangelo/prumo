// Drawings of Planejamentos: covers by kind, the day's map and the kind tag.
import { CalendarIcon, PartyIcon, PlaneIcon } from "@/components/app/icons";
import { KIND_ONE, type PlanningKind } from "@/lib/domain/planning";
import { cn } from "@/lib/utils";

export const KIND_TINT: Record<PlanningKind, string> = {
  trip: "bg-[#e6ecf6] text-[#2b4579]",
  event: "bg-warning-bg text-warning-fg",
  party: "bg-[#f3eef8] text-[#4e3f73]",
};

export function KindIcon({ kind, className }: { kind: PlanningKind; className?: string }) {
  const Icon = kind === "trip" ? PlaneIcon : kind === "party" ? PartyIcon : CalendarIcon;
  return <Icon className={className} strokeWidth={1.8} />;
}

/** "Viagem", "Viagem · Nosso": what it is and who sees it. */
export function KindTag({ kind, suffix, className }: { kind: PlanningKind; suffix?: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium", KIND_TINT[kind], className)}>
      <KindIcon kind={kind} className="size-3" />
      {KIND_ONE[kind]}
      {suffix ? ` · ${suffix}` : ""}
    </span>
  );
}

const slice = { preserveAspectRatio: "xMidYMid slice", "aria-hidden": true, className: "block size-full" } as const;

function BeachCover({ tall }: { tall?: boolean }) {
  const y = tall
    ? { h: 180, sun: 58, a: "M0 104 C 80 94, 170 115, 350 99 V 180 H 0 Z", b: "M0 126 C 90 115, 200 137, 350 122 V 180 H 0 Z", c: "M0 151 C 120 140, 230 162, 350 148 V 180 H 0 Z", trunk: "M64 155 C 70 108, 78 81, 92 58", top: 58 }
    : { h: 120, sun: 38, a: "M0 70 C 80 62, 170 77, 350 66 V 120 H 0 Z", b: "M0 84 C 90 77, 200 91, 350 82 V 120 H 0 Z", c: "M0 101 C 120 94, 230 108, 350 98 V 120 H 0 Z", trunk: "M64 103 C 70 72, 78 54, 92 38", top: 38 };
  const leaf = `M92 ${y.top}`;
  return (
    <svg viewBox={`0 0 350 ${y.h}`} {...slice}>
      <rect width="350" height={y.h} fill="#D9E7EF" />
      <circle cx="270" cy={y.sun} r="26" fill="#F2D488" />
      <path d={y.a} fill="#7FAFC4" />
      <path d={y.b} fill="#4F8AA6" />
      <path d={y.c} fill="#E9D7B5" />
      <path d={y.trunk} stroke="#6B4F33" strokeWidth="5" fill="none" strokeLinecap="round" />
      <path d={`${leaf} c -20 -8 -38 2 -46 14 ${leaf} c 18 -12 38 -8 48 4 ${leaf} c -6 -18 4 -30 16 -36 ${leaf} c -22 2 -30 16 -32 28`} stroke="#2F6A4F" strokeWidth="6" fill="none" strokeLinecap="round" />
    </svg>
  );
}

const FLAGS = ["#1D4D3F", "#B4582A", "#3A5BA0", "#F2D488"];

function PartyCover() {
  return (
    <svg viewBox="0 0 350 120" {...slice}>
      <rect width="350" height="120" fill="#F3EEF8" />
      <path d="M0 26 Q 175 46 350 26" stroke="#4A4E48" strokeWidth="1.5" fill="none" />
      {Array.from({ length: 9 }, (_, i) => (
        <path key={i} d={`M${20 + 36 * i} 30 l14 26 l14 -26 Z`} fill={FLAGS[i % FLAGS.length]} />
      ))}
      <rect x="120" y="86" width="110" height="46" rx="6" fill="#fff" stroke="#C9CCC6" />
      <rect x="140" y="66" width="70" height="22" rx="4" fill="#fff" stroke="#C9CCC6" />
      <path d="M175 52v14" stroke="#B4582A" strokeWidth="3" strokeLinecap="round" />
      <circle cx="175" cy="48" r="4" fill="#F2D488" />
    </svg>
  );
}

function EventCover() {
  return (
    <svg viewBox="0 0 350 120" {...slice}>
      <rect width="350" height="120" fill="#F5EDD8" />
      {[60, 130, 205, 285].map((x, i) => (
        <g key={x}>
          <path d={`M${x} 0 v${i % 2 ? 30 : 46}`} stroke="#8A6100" strokeWidth="1.5" />
          <circle cx={x} cy={i % 2 ? 38 : 54} r="8" fill="#F2D488" />
        </g>
      ))}
      <path d="M0 98 C 90 88, 240 106, 350 94 V 120 H 0 Z" fill="#E3D3A8" />
      <circle cx="166" cy="82" r="15" stroke="#8A6100" strokeWidth="4" fill="none" />
      <circle cx="186" cy="82" r="15" stroke="#B4582A" strokeWidth="4" fill="none" />
    </svg>
  );
}

/** Cover of a planning: the latest photo of its album, or a drawing of its kind. */
export function PlanningCover({ kind, photoId, tall, className }: { kind: PlanningKind; photoId?: string | null; tall?: boolean; className?: string }) {
  return (
    <div className={cn("overflow-hidden", tall ? "h-[180px]" : "h-[120px]", className)}>
      {photoId ? (
        // eslint-disable-next-line @next/next/no-img-element -- private file, served only to who can see it
        <img src={`/plans/files/${photoId}`} alt="" className="block size-full object-cover" />
      ) : kind === "trip" ? (
        <BeachCover tall={tall} />
      ) : kind === "party" ? (
        <PartyCover />
      ) : (
        <EventCover />
      )}
    </div>
  );
}

/** Not a real map: the stops of the day in order, over drawn streets. The link under it opens the real one. */
export function RouteSketch({ stops }: { stops: number }) {
  const count = Math.min(stops, 8);
  const points = Array.from({ length: count }, (_, i) => ({
    x: count === 1 ? 175 : Math.round(34 + (282 * i) / (count - 1)),
    y: [34, 62, 44, 76, 30, 58, 40, 70][i],
  }));
  return (
    <svg viewBox="0 0 350 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="block h-[120px] w-full">
      <rect width="350" height="120" fill="#EEF0EA" />
      <path d="M0 92 C 60 86, 110 100, 180 88 S 300 70, 350 78 V 120 H 0 Z" fill="#CFE0EA" />
      <path d="M30 0 L 60 120 M120 0 L 140 120 M210 0 L 220 120 M0 40 H350 M0 70 H350" stroke="#fff" strokeWidth="5" fill="none" />
      {count > 1 ? <polyline points={points.map((p) => `${p.x},${p.y}`).join(" ")} stroke="#1D4D3F" strokeWidth="2.5" strokeDasharray="5 5" fill="none" /> : null}
      {points.map((p, i) => (
        <g key={i}>
          <circle cx={p.x} cy={p.y} r="9" fill="#1D4D3F" stroke="#fff" strokeWidth="2" />
          <text x={p.x} y={p.y + 3.5} textAnchor="middle" fontSize="10" fontWeight="600" fill="#fff">{i + 1}</text>
        </g>
      ))}
    </svg>
  );
}
