import Link from "next/link";

import { Avatar, SegmentBar } from "@/components/app/couple";
import { Money } from "@/components/app/money";
import { cardBox, type Crew } from "@/components/app/planning-bits";
import { evenOut, planningTotals } from "@/lib/domain/planning";

const TO_PAY = "#7FB89C";
type Totals = ReturnType<typeof planningTotals>;

function Legend({ color, label, cents }: { color: string; label: string; cents: number }) {
  return (
    <span className="flex items-center gap-1.5">
      <span aria-hidden="true" className="size-2 rounded-full" style={{ background: color }} />
      {label} <Money cents={cents} />
    </span>
  );
}

/** Comprometido against the budget: paid, to pay, and what is still free. */
export function BudgetCard({ totals, budgetCents, editHref, children }: { totals: Totals; budgetCents: number | null; editHref: string; children?: React.ReactNode }) {
  const free = (budgetCents ?? 0) - totals.committedCents;
  return (
    <section className={`${cardBox} grid gap-3`} aria-label="Orçamento">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="label-mono">Comprometido</p>
          <p className="tabular mt-1 text-[28px] font-medium leading-tight tracking-[-0.03em]"><Money cents={totals.committedCents} /></p>
        </div>
        <div className="min-w-0 text-right">
          <p className="label-mono">Orçamento</p>
          {budgetCents ? (
            <p className="tabular mt-1.5 text-[17px] font-medium"><Money cents={budgetCents} /></p>
          ) : (
            <Link href={editHref} className="inline-flex min-h-11 items-center text-sm font-medium">Definir</Link>
          )}
        </div>
      </div>
      <SegmentBar
        total={budgetCents ?? Math.max(1, totals.committedCents)}
        label="Pago e a pagar em relação ao orçamento"
        segments={[{ value: totals.paidCents, color: "var(--primary)" }, { value: totals.toPayCents, color: TO_PAY }]}
      />
      <div className="tabular flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
        <Legend color="var(--primary)" label="Pago" cents={totals.paidCents} />
        <Legend color={TO_PAY} label="A pagar" cents={totals.toPayCents} />
        {budgetCents && free >= 0 ? <Legend color="var(--border)" label="Livre" cents={free} /> : null}
      </div>
      {budgetCents && free < 0 ? <p className="text-[13px] font-medium text-danger">Passou <Money cents={-free} /> do orçamento.</p> : null}
      {totals.hasEstimates ? <p className="text-[13px] text-muted-foreground">Inclui valores estimados (≈).</p> : null}
      {children}
    </section>
  );
}

/** "Quem pagou", and the transfer that would leave both even. */
export function WhoPaid({ totals, crew }: { totals: Totals; crew: Crew }) {
  if (crew.length < 2 || totals.paidCents === 0) return null;
  const even = evenOut(totals.paidBy, crew[0].userId, crew[1].userId);
  const name = (id: string) => crew.find((c) => c.userId === id)?.person.name ?? "";
  return (
    <section className={`${cardBox} grid gap-3`}>
      <h2 className="text-base font-semibold">Quem pagou</h2>
      {crew.map((c) => (
        <div key={c.userId} className="flex items-center gap-2.5">
          <Avatar person={c.person} size={28} />
          <span className="flex-1 text-[15px]">{c.person.name}</span>
          <span className="tabular text-[15px] font-medium"><Money cents={totals.paidBy.get(c.userId) ?? 0} /></span>
        </div>
      ))}
      <div className="flex items-center justify-between gap-3 border-t border-border pt-3 text-[14px]">
        <span className="text-muted-foreground">{even ? "Para ficar 50/50" : "Já está 50/50"}</span>
        {even ? <span className="tabular font-medium">{name(even.from)} → {name(even.to)} <Money cents={even.cents} /></span> : null}
      </div>
    </section>
  );
}
