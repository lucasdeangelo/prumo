"use client";

import Link from "next/link";
import * as React from "react";

import { useQuiet } from "@/components/app/freshness";
import { setGoing, useGoing } from "@/lib/client/going";
import { cn } from "@/lib/utils";

/** A click that stays in this tab (not "open in a new one"). */
export const staysHere = (event: React.MouseEvent) => !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

/**
 * Link that switches what the same screen shows (month, filter, tab). The tapped one lights up at once
 * and the rest of the screen dims until the data arrives (globals.css, [data-going]).
 * `group` names the set it belongs to; `warm` brings it ahead of the tap when the app is quiet.
 */
export function PickLink({ group, href, active, on, off, warm, className, children, ...props }: { group: string; href: string; active: boolean; on: string; off: string; warm?: boolean } & Omit<React.ComponentProps<typeof Link>, "href" | "prefetch" | "onClick">) {
  const going = useGoing(group);
  const quiet = useQuiet();
  const lit = going ? going === href : active;
  return (
    <Link
      href={href}
      prefetch={warm && quiet && !active ? true : null}
      onClick={(event) => {
        if (!active && staysHere(event)) setGoing({ group, href });
      }}
      aria-current={lit ? "page" : undefined}
      data-going={going === href ? "" : undefined}
      className={cn(className, lit ? on : off)}
      {...props}
    >
      {children}
    </Link>
  );
}

/** Link to a very likely next screen: loaded ahead of the tap when the app is quiet. */
export function WarmLink(props: Omit<React.ComponentProps<typeof Link>, "prefetch">) {
  return <Link prefetch={useQuiet() ? true : null} {...props} />;
}
