import Link from "next/link";

import { AccountChoiceForm, Steps, StepHeader } from "@/components/app/import-forms";
import { Money } from "@/components/app/money";
import { importDraft } from "@/lib/mobile/screens/imports";

export const metadata = { title: "Escolher extrato · Prumo" };

function Line({ label, children, first }: { label: string; children: React.ReactNode; first?: boolean }) {
  return (
    <div className={first ? "flex justify-between gap-3 pb-[11px] text-sm" : "flex justify-between gap-3 border-t border-border py-[11px] text-sm"}>
      <span className="text-muted-foreground">{label}</span>
      <span className="tabular text-right">{children}</span>
    </div>
  );
}

export default async function ImportDraftPage({ params }: { params: Promise<{ id: string }> }) {
  const d = await importDraft(await params);
  const r = d.recognized;
  return (
    <div className="grid gap-4">
      <StepHeader back="/settings/import/new" step={1} />
      <Steps step={1} />
      <div className="grid gap-1.5">
        <h1 className="text-2xl font-medium tracking-[-0.02em]">Mande o extrato</h1>
        <p className="text-[13px] leading-[19px] text-muted-foreground">O Prumo reconhece o banco, a conta e o período pelo arquivo.</p>
      </div>

      <section className="grid gap-3 rounded-2xl border-[1.5px] border-primary bg-card p-[18px]">
        <div className="flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-muted text-[#4a4e48]">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-5"><path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z" /><path d="M14 3v5h5M9 13h6M9 17h4" /></svg>
          </span>
          <span className="grid min-w-0 flex-1 gap-0.5">
            <span className="truncate text-[13px] font-medium">{d.fileName}</span>
            <span className="text-xs text-muted-foreground">{d.sizeLabel} · lido agora</span>
          </span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-5 text-success"><path d="M5 12l5 5 9-10" /></svg>
        </div>
        <div className="border-t border-border" />
        <p className="label-mono">Reconhecemos</p>
        <div>
          <Line label="Banco" first>{r.bank ?? "Não informado"}</Line>
          {r.last4 ? <Line label="Conta">•• {r.last4}</Line> : null}
          {d.known ? (
            <>
              <Line label="Período">{r.period}</Line>
              <Line label="Lançamentos">{r.count}</Line>
              {r.balanceCents !== null ? <Line label="Saldo final no extrato"><Money cents={r.balanceCents} /></Line> : null}
            </>
          ) : (
            <Line label="Colunas">você indica no próximo passo</Line>
          )}
        </div>
      </section>

      <AccountChoiceForm id={d.id} accounts={d.accounts} suggested={d.suggested} newAccountName={d.newAccountName} known={d.known} />
      <Link href="/settings/import/new" className="-mt-2 text-center text-xs text-muted-foreground">Mandar outro arquivo</Link>
    </div>
  );
}
