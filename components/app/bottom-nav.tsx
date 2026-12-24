"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { useQuiet } from "@/components/app/freshness";
import { BagIcon, CalendarIcon, CardIcon, FlagIcon, HomeIcon } from "@/components/app/icons";
import { staysHere } from "@/components/app/pick-link";
import { setGoing, useGoing } from "@/lib/client/going";
import { cn } from "@/lib/utils";

// Navigation map: fixed bottom bar Início · Mês · Cartões · Compras · Planos.
// Upcoming bills and Assinaturas live under Mês; Investimentos and Ajustes open from Início.
const ITEMS = [
  { href: "/overview", label: "Início", icon: HomeIcon, match: ["/overview", "/settings", "/investments"] },
  { href: "/monthly", label: "Mês", icon: CalendarIcon, match: ["/monthly", "/upcoming", "/transactions", "/subscriptions"] },
  { href: "/cards", label: "Cartões", icon: CardIcon, match: ["/cards"] },
  { href: "/purchases", label: "Compras", icon: BagIcon, match: ["/purchases"] },
  { href: "/plans", label: "Planos", icon: FlagIcon, match: ["/plans"] },
];

/** `month` (AAAA-MM) points Mês straight at the current month, skipping a redirect. */
export function BottomNav({ month }: { month: string }) {
  const pathname = usePathname();
  // The tapped tab lights up at once; when the address changes, it is what counts again.
  const going = useGoing("tabs");
  // The whole tabs load ahead of the tap, but only while nothing is being saved: each save would
  // otherwise bring the five screens again.
  const quiet = useQuiet();
  return (
    <nav aria-label="Navegação principal" className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto grid max-w-2xl grid-cols-5 px-2 pt-1.5 pb-2">
        {ITEMS.map(({ href, label, icon: Icon, match }) => {
          const target = href === "/monthly" ? `/monthly/${month}` : href;
          const active = going ? going === target : match.some((m) => pathname === m || pathname.startsWith(`${m}/`));
          return (
            <li key={href}>
              <Link
                href={target}
                prefetch={quiet && pathname !== target ? true : null}
                onClick={(event) => {
                  if (pathname !== target && staysHere(event)) setGoing({ group: "tabs", href: target });
                }}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-[52px] flex-col items-center justify-center gap-1 text-[11px] no-underline",
                  active ? "font-semibold text-primary hover:text-primary" : "font-medium text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="size-[22px]" strokeWidth={active ? 2 : 1.6} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
