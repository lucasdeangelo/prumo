import Link from "next/link";

import { InstitutionMark } from "@/components/app/couple";
import { FormatTag, StepHeader, UploadIcon } from "@/components/app/import-forms";
import { Money } from "@/components/app/money";
import { importList } from "@/lib/mobile/screens/imports";

export const metadata = { title: "Importar extratos · Prumo" };

const Label = ({ children }: { children: React.ReactNode }) => (
  <span className="whitespace-nowrap rounded-[6px] border border-border bg-card px-1.5 py-px text-[11px] font-medium text-[#4a4e48]">{children}</span>
);

export default async function ImportListPage() {
  const d = await importList();
  return (
    <div className="grid gap-4">
      <StepHeader back="/settings" />
      <div className="grid gap-1.5">
        <h1 className="text-2xl font-medium tracking-[-0.02em]">Importar extratos</h1>
        <p className="text-[13px] leading-[19px] text-muted-foreground">Para bancos que não conectam pelo MeuPluggy. Você baixa o extrato no app do banco e manda aqui. Sem senha do banco, sem sincronização automática.</p>
      </div>

      {d.accounts.length > 0 ? (
        <section className="grid gap-2">
          <p className="label-mono px-1">Suas contas por extrato</p>
          <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
            {d.accounts.map((a) => (
              <li key={a.id}>
                <Link href={`/settings/import/new?account=${a.id}`} className="flex min-h-[60px] items-center gap-3 px-4 py-3 text-foreground no-underline hover:bg-[#fafaf8] hover:text-foreground">
                  <InstitutionMark name={a.institution ?? a.name} />
                  <span className="grid min-w-0 flex-1 gap-[3px]">
                    <span className="truncate text-[13px] font-medium">{a.name}{a.last4 && !a.name.includes(a.last4) ? ` •• ${a.last4}` : ""}</span>
                    {a.stale ? (
                      <span className="text-xs text-warning">Último extrato há {a.daysSince} dias</span>
                    ) : (
                      <span className="text-xs text-muted-foreground">Último extrato: {a.lastMonth ?? "—"}, importado em {a.importedOn}</span>
                    )}
                    <span className="flex gap-1.5">
                      <Label>Importação manual</Label>
                      {d.partnerName ? <Label>{a.visibilityLabel}</Label> : null}
                    </span>
                  </span>
                  <span className="grid justify-items-end gap-0.5">
                    {a.balanceCents !== null ? <Money cents={a.balanceCents} className="tabular text-[13px] font-medium" /> : null}
                    <span className="text-xs text-primary">Importar</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <Link href="/settings/import/new" className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-primary px-5 text-base font-medium text-primary-foreground no-underline hover:bg-primary-press hover:text-primary-foreground">
        <UploadIcon className="size-[18px]" /> Importar um extrato
      </Link>

      <section className="grid gap-3 rounded-2xl border border-border bg-card p-[18px]">
        <h2 className="text-base font-semibold">Formatos que o Prumo lê</h2>
        <div className="grid gap-2.5 text-[13px] leading-[19px]">
          <p className="flex items-start gap-3"><FormatTag>OFX</FormatTag><span className="flex-1 text-muted-foreground">O melhor: data, valor e descrição já vêm separados. Quase todo banco oferece.</span></p>
          <p className="flex items-start gap-3"><FormatTag>CSV</FormatTag><span className="flex-1 text-muted-foreground">Planilha do extrato. Se as colunas forem diferentes, você indica qual é qual.</span></p>
          <p className="flex items-start gap-3"><FormatTag>PDF</FormatTag><span className="flex-1 text-muted-foreground">Extrato em PDF do app. Lemos as linhas, e você confere antes de salvar.</span></p>
        </div>
      </section>

      <details className="rounded-2xl border border-border bg-card p-4" open={d.accounts.length === 0}>
        <summary className="min-h-7 cursor-pointer text-[13px] font-medium">Como baixar o extrato {d.help.bank === "seu banco" ? "no seu banco" : `no ${d.help.bank}`}</summary>
        <ol className="mt-2 grid list-decimal gap-1.5 pl-[18px] text-[13px] leading-[19px] text-muted-foreground">
          {d.help.steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
      </details>

      <p className="flex items-start gap-2.5 rounded-xl bg-[#e6ecf6] px-4 py-3.5 text-[13px] leading-[19px] text-[#233a63]">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden="true" className="mt-px size-[18px] shrink-0"><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8v.5" /></svg>
        <span>Se o banco voltar a funcionar no MeuPluggy, dá para trocar a conta para Open Finance sem perder o que já foi importado.</span>
      </p>
    </div>
  );
}
