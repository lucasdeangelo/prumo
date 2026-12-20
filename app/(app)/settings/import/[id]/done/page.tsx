import Link from "next/link";

import { statementReminderAction, undoImportAction } from "@/app/(app)/settings/import/actions";
import { Steps, StepHeader } from "@/components/app/import-forms";
import { Money } from "@/components/app/money";
import { SubmitButton } from "@/components/ui/form";
import { importDone } from "@/lib/mobile/screens/imports";
import { cn } from "@/lib/utils";

export const metadata = { title: "Extrato importado · Prumo" };

export default async function ImportDonePage({ params }: { params: Promise<{ id: string }> }) {
  const d = await importDone(await params);
  if (d.status === "undone") {
    return (
      <div className="grid gap-4">
        <StepHeader back="/settings/import" />
        <h1 className="text-2xl font-medium tracking-[-0.02em]">Importação desfeita</h1>
        <p className="text-sm text-muted-foreground">Os lançamentos desse extrato saíram do Prumo.</p>
        <Link href="/settings/import" className="inline-flex min-h-[52px] items-center justify-center rounded-full bg-primary px-5 text-base font-medium text-primary-foreground hover:text-primary-foreground">Voltar</Link>
      </div>
    );
  }
  return (
    <div className="grid gap-4">
      <StepHeader step={3} />
      <Steps step={3} />
      <div className="grid justify-items-start gap-3 pt-3">
        <span className="flex size-14 items-center justify-center rounded-2xl bg-secondary text-primary">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-7"><path d="M5 12l5 5 9-10" /></svg>
        </span>
        <h1 className="text-2xl font-medium tracking-[-0.02em]">{d.title}</h1>
        <p className="text-[13px] leading-[19px] text-muted-foreground">
          {d.imported === 0 ? "Nenhum lançamento novo: tudo já estava no Prumo." : `${d.imported} ${d.imported === 1 ? "lançamento entrou" : "lançamentos entraram"}.`}
          {d.balanceCents !== null ? <> O saldo da conta agora é <Money cents={d.balanceCents} />, igual ao do extrato.</> : null}
        </p>
      </div>

      <section className="rounded-2xl border border-border bg-card px-[18px] py-1.5">
        {d.oursCount > 0 ? (
          <div className="flex justify-between gap-3 py-[11px] text-sm"><span className="text-muted-foreground">Foram para o Nosso</span><span className="tabular">{d.oursCount} · <Money cents={d.oursCents} /></span></div>
        ) : null}
        <div className={cn("flex justify-between gap-3 py-[11px] text-sm", d.oursCount > 0 && "border-t border-border")}><span className="text-muted-foreground">Ficaram no Meu</span><span className="tabular">{d.imported - d.oursCount}</span></div>
        {d.skipped > 0 ? <div className="flex justify-between gap-3 border-t border-border py-[11px] text-sm"><span className="text-muted-foreground">Ficaram de fora</span><span className="tabular">{d.skipped}</span></div> : null}
        {d.partnerName && d.account ? <div className="flex justify-between gap-3 border-t border-border py-[11px] text-sm"><span className="text-muted-foreground">{d.partnerName} vê desta conta</span><span>{d.account.visibilityLabel}</span></div> : null}
      </section>

      {d.account ? (
        <form action={statementReminderAction}>
          <input type="hidden" name="account" value={d.account.id} />
          <input type="hidden" name="on" value={d.account.reminder ? "false" : "true"} />
          <button type="submit" className="flex w-full items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3.5 text-left">
            <span>
              <span className="block text-[13px] font-medium">Lembrar de importar</span>
              <span className="block text-xs text-muted-foreground">Todo dia 1º, avisamos no WhatsApp para mandar o extrato do mês</span>
            </span>
            <span aria-hidden="true" className={cn("flex h-6 w-10 shrink-0 items-center rounded-full p-0.5", d.account.reminder ? "justify-end bg-primary" : "justify-start bg-[#cdd0ca]")}>
              <span className="size-5 rounded-full bg-white" />
            </span>
            <span className="sr-only">{d.account.reminder ? "Ligado" : "Desligado"}</span>
          </button>
        </form>
      ) : null}

      <p className="flex items-start gap-2.5 rounded-xl border border-border bg-card px-4 py-3.5 text-[13px] leading-[19px] text-muted-foreground">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden="true" className="mt-px size-[18px] shrink-0"><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8v.5" /></svg>
        <span>Contas por extrato não se atualizam sozinhas. {d.nextMonth ? `Lançamentos de ${d.nextMonth} aparecem` : "Lançamentos novos aparecem"} quando você mandar o próximo extrato, ou se lançar pelo WhatsApp.</span>
      </p>

      <Link href={d.month ? `/monthly/${d.month}` : "/monthly"} className="inline-flex min-h-[52px] items-center justify-center rounded-full bg-primary px-5 text-base font-medium text-primary-foreground no-underline hover:bg-primary-press hover:text-primary-foreground">Ver no Mês</Link>
      <form action={undoImportAction} className="-mt-2">
        <input type="hidden" name="id" value={d.id} />
        <SubmitButton variant="ghost" pendingText="Desfazendo…" className="w-full text-primary">Desfazer importação</SubmitButton>
      </form>
    </div>
  );
}
