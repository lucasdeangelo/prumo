import { importRulesAction } from "@/app/(app)/settings/import/actions";
import { ReviewForm, Steps, StepHeader } from "@/components/app/import-forms";
import { Money } from "@/components/app/money";
import { importReview } from "@/lib/mobile/screens/imports";
import { cn } from "@/lib/utils";

export const metadata = { title: "Confira antes de salvar · Prumo" };

function Line({ label, children, strong, first }: { label: string; children: React.ReactNode; strong?: boolean; first?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-3 py-[11px] text-sm", !first && "border-t border-border")}>
      <span className={strong ? "font-medium" : "text-muted-foreground"}>{label}</span>
      <span className={cn("tabular", strong && "font-medium")}>{children}</span>
    </div>
  );
}

export default async function ImportReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const d = await importReview(await params);
  const t = d.totals;
  const note =
    t.consistent === true
      ? "Bate com o saldo do extrato. Nenhum lançamento faltando."
      : t.consistent === false
        ? "Os saldos linha a linha não batem com os valores: pode faltar algum lançamento no arquivo."
        : d.hasBalance
          ? "Saldo do início calculado a partir do saldo final do extrato."
          : "O arquivo não traz o saldo. O saldo da conta não muda.";

  // Between the counters and the lists, as in the design: the balance check and the rules switch.
  const summary = (
    <>
      <section className="rounded-2xl border border-border bg-card px-[18px] py-1.5">
        {t.startCents !== null ? <Line label="Saldo no início" first><Money cents={t.startCents} /></Line> : null}
        <Line label="Entradas" first={t.startCents === null}><span className="text-success">+<Money cents={t.inCents} /></span></Line>
        <Line label="Saídas">−<Money cents={t.outCents} /></Line>
        {t.endCents !== null ? <Line label="Saldo final" strong><Money cents={t.endCents} /></Line> : null}
        <p className={cn("pb-2.5 text-xs", t.consistent === false ? "text-warning" : "text-muted-foreground")}>{note}</p>
      </section>
      <form action={importRulesAction}>
        <input type="hidden" name="id" value={d.id} />
        <input type="hidden" name="on" value={d.applyRules ? "false" : "true"} />
        <button type="submit" className="flex min-h-11 w-full items-center justify-between gap-3 px-1 text-left">
          <span>
            <span className="block text-[13px] font-medium">Aplicar suas regras de categoria</span>
            <span className="block text-xs text-muted-foreground">As mesmas de Tags e regras</span>
          </span>
          <span aria-hidden="true" className={cn("flex h-6 w-10 shrink-0 items-center rounded-full p-0.5", d.applyRules ? "justify-end bg-primary" : "justify-start bg-[#cdd0ca]")}>
            <span className="size-5 rounded-full bg-white" />
          </span>
          <span className="sr-only">{d.applyRules ? "Ligado" : "Desligado"}</span>
        </button>
      </form>
    </>
  );

  return (
    <div className="grid gap-4">
      <StepHeader back={`/settings/import/${d.id}`} step={2} />
      <Steps step={2} />
      <div className="grid gap-1.5">
        <h1 className="text-2xl font-medium tracking-[-0.02em]">Confira antes de salvar</h1>
        <p className="text-[13px] leading-[19px] text-muted-foreground">
          {d.accountName} · {d.period} · {d.counts.read} {d.counts.read === 1 ? "lançamento lido" : "lançamentos lidos"}
        </p>
      </div>
      <ReviewForm id={d.id} items={d.items} tags={d.tags} toImport={d.toImport} newCount={d.counts.new} summary={summary} />
    </div>
  );
}
