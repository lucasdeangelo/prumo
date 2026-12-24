"use client";

import { usePathname } from "next/navigation";

import { routeKind, type RouteKind } from "@/lib/client/route-kind";
import { cn } from "@/lib/utils";

const Block = ({ className }: { className: string }) => <div className={cn("rounded-2xl bg-muted", className)} />;

/** Outline of the screen that is arriving: shown on the tap, before the server answers. */
export function Outline({ kind }: { kind: RouteKind }) {
  return (
    <div className="grid animate-pulse gap-5" role="status" aria-busy="true" aria-label="Carregando">
      {kind === "tab" ? (
        <>
          <Block className="h-10 w-40 rounded-full" />
          <div className="grid gap-2"><Block className="h-7 w-56 rounded-lg" /><Block className="h-4 w-32 rounded-lg" /></div>
          <Block className="h-32" />
          <Block className="h-48" />
          <Block className="h-24" />
        </>
      ) : (
        <>
          <div className="flex h-11 items-center gap-3"><Block className="size-9 rounded-full" /><Block className="h-6 w-44 rounded-lg" /></div>
          {kind === "form" ? (
            <>
              {[0, 1, 2, 3].map((i) => <div key={i} className="grid gap-2"><Block className="h-4 w-24 rounded-lg" /><Block className="h-12 rounded-[10px]" /></div>)}
              <Block className="h-12 rounded-full" />
            </>
          ) : (
            <>
              <Block className="h-28" />
              <div className="grid gap-px overflow-hidden rounded-2xl">{[0, 1, 2, 3, 4].map((i) => <Block key={i} className="h-16 rounded-none" />)}</div>
              <Block className="h-24" />
            </>
          )}
        </>
      )}
    </div>
  );
}

/** The outline of the address being opened. */
export function RouteOutline() {
  return <Outline kind={routeKind(usePathname())} />;
}
