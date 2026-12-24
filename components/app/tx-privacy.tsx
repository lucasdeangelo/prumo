import Link from "next/link";

import { clearSurpriseAction, txPrivacyAction } from "@/app/(app)/couple-actions";
import { SpaceChip, VisibilityBadge } from "@/components/app/couple";
import { Card, CardTitle } from "@/components/ui/card";
import { Money } from "@/components/app/money";
import { TapButton, TapForm, TapOption, TapSwitch, TapWhen } from "@/components/app/tap";
import { formatDayShort } from "@/lib/domain/dates";

type Tx = {
  id: string;
  type: "credit" | "debit";
  amount_cents: number;
  scope: "mine" | "ours" | "partner";
  privacy: "account" | "category_only" | "hidden";
  surprise_until: string | null;
  free_money: boolean;
};

const ACCOUNT_DEFAULT: Record<string, string> = {
  private: "a conta é só sua, então nada aparece",
  totals: "a conta mostra só totais",
  details: "padrão da conta",
};

function Choice({ value, current, title, body }: { value: string; current: string; title: string; body?: React.ReactNode }) {
  return (
    <TapOption name="privacy" value={value} current={current} className="flex w-full items-start gap-3 rounded-[10px] border bg-card px-3.5 py-3 text-left" on="border-foreground" off="border-border hover:border-[#cdd0ca]">
      <TapWhen
        name="privacy"
        value={value}
        current={current}
        then={<span aria-hidden="true" className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border border-primary"><span className="size-2.5 rounded-full bg-primary" /></span>}
        otherwise={<span aria-hidden="true" className="mt-0.5 size-5 shrink-0 rounded-full border border-[#b9bdb6]" />}
      />
      <span className="min-w-0">
        <span className="block text-[15px] font-medium">{title}</span>
        {body ? <span className="block text-[13px] text-muted-foreground">{body}</span> : null}
      </span>
    </TapOption>
  );
}

/** "De quem é este gasto" + "O que Rafa vê" for the owner of a fact. */
export function TxPrivacySection({ tx, partnerName, accountVisibility, tagName, today, meColor }: { tx: Tx; partnerName: string; accountVisibility: "private" | "totals" | "details" | null; tagName: string | null; today: string; meColor: "blue" | "terracotta" }) {
  const returnTo = `/transactions/${tx.id}`;
  const surpriseActive = tx.surprise_until && tx.surprise_until >= today;
  const isShared = tx.scope === "ours";
  const sees = tx.privacy === "account" && tx.free_money ? "" : tx.privacy;

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <SpaceChip space={isShared ? "nosso" : "meu"} caption={isShared ? "Nosso · os dois veem" : tx.scope === "partner" ? `De ${partnerName} · no seu cartão` : "Meu · lançamento seu"} me={meColor} />
        {surpriseActive ? <VisibilityBadge kind="surprise" until={formatDayShort(tx.surprise_until!)} /> : null}
      </div>

      {tx.scope !== "partner" ? (
        <Card className="grid gap-3">
          <CardTitle>De quem é {tx.type === "debit" ? "este gasto" : "esta entrada"}</CardTitle>
          <TapForm action={txPrivacyAction} fields={{ id: tx.id, returnTo }} className="grid grid-cols-2 gap-1 rounded-full bg-muted p-1">
            {(["mine", "ours"] as const).map((scope) => (
              <TapOption key={scope} name="scope" value={scope} current={tx.scope} className="min-h-10 rounded-full text-sm font-medium" on="bg-card font-semibold text-primary shadow-[0_1px_3px_rgba(18,21,18,0.1)]" off="text-muted-foreground">
                {scope === "mine" ? "Meu" : "Nosso"}
              </TapOption>
            ))}
          </TapForm>
          {isShared ? <p className="text-[13px] text-muted-foreground">{partnerName} vê tudo, e entra no orçamento do lar e na divisão.</p> : null}
        </Card>
      ) : null}

      {tx.scope === "mine" ? (
        <Card className="grid gap-3">
          <CardTitle>O que {partnerName} vê</CardTitle>
          <TapForm action={txPrivacyAction} fields={{ id: tx.id, returnTo }} className="grid gap-3">
            <Choice value="account" current={sees} title="Tudo" body={`Loja, categoria, valor e data. ${accountVisibility ? ACCOUNT_DEFAULT[accountVisibility].charAt(0).toUpperCase() + ACCOUNT_DEFAULT[accountVisibility].slice(1) : "Padrão da conta"}.`} />
            <Choice value="category_only" current={sees} title="Só categoria e valor" body={<>{partnerName} vê “{tagName ?? "Outros"} · <Money cents={tx.amount_cents} />”, sem o nome da loja.</>} />
            <Choice value="hidden" current={sees} title={`Ocultar de ${partnerName}`} body="Não aparece para ele. O saldo da conta continua o mesmo." />
          </TapForm>
          {tx.type === "debit" ? (
            <TapSwitch action={txPrivacyAction} fields={{ id: tx.id, returnTo }} name="freeMoney" on={tx.free_money} title="Dinheiro livre" hint={`${partnerName} vê só o total do mês, nunca onde foi.`} className="rounded-[10px] border border-border bg-card px-3.5 py-3" />
          ) : null}
          {tx.type === "debit" ? (
            surpriseActive ? (
              <TapForm action={clearSurpriseAction} fields={{ id: tx.id }} className="flex items-center justify-between gap-3 rounded-[10px] border border-border px-3.5 py-3">
                <span className="text-sm">Surpresa até {formatDayShort(tx.surprise_until!)}</span>
                <TapButton variant="ghost" size="sm" busy="Revelada ✓" className="px-0 text-primary">Revelar agora</TapButton>
              </TapForm>
            ) : (
              <Link href={`/transactions/${tx.id}/surprise`} className="flex items-center justify-between rounded-[10px] border border-border bg-card px-3.5 py-3 text-foreground no-underline hover:text-foreground">
                <span>
                  <span className="block text-[15px] font-medium">Modo surpresa</span>
                  <span className="block text-[13px] text-muted-foreground">É um presente? Guarde até uma data.</span>
                </span>
                <span aria-hidden="true" className="text-muted-foreground">›</span>
              </Link>
            )
          ) : null}
          {tagName ? (
            <Link href="/privacy/rules" className="text-sm font-medium">Fazer isso sempre em {tagName} · Criar uma regra de privacidade</Link>
          ) : null}
          <p className="text-[13px] text-muted-foreground">{partnerName} não recebe aviso quando você muda o que ele vê. Lançamentos ocultos não aparecem como “ocultos” para ele.</p>
        </Card>
      ) : null}
    </>
  );
}
