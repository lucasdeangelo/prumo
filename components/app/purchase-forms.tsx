"use client";

import { useState } from "react";

import {
  addItemAction,
  addSavingAction,
  createListAction,
  createPlanAction,
  linkListDebitAction,
  repeatListAction,
  saveLinkAction,
  saveReserveAction,
  updateItemAction,
  updateLinkAction,
  updatePlanAction,
  type FormState,
} from "@/app/(app)/purchases/actions";
import { SaveForm, useSave } from "@/components/app/save-form";
import { Field, FormMessage, Input, Segmented, Select, SubmitButton } from "@/components/ui/form";
import { centsToInput, formatBRL, parseBRL } from "@/lib/domain/money";
import { PLAN_KIND_HINT, PLAN_KIND_ONE, PLAN_KINDS, readyMonth, WEEKDAY_LABEL, type PlanKind } from "@/lib/domain/purchases";
import { cn } from "@/lib/utils";

const radioCard =
  "flex min-h-14 cursor-pointer flex-col justify-center gap-0.5 rounded-[12px] border border-border bg-card px-4 py-3 transition peer-checked:border-primary peer-checked:bg-secondary peer-focus-visible:ring-2 peer-focus-visible:ring-ring";

function SpaceChoice({ partnerName, defaultSpace }: { partnerName: string; defaultSpace: "meu" | "nosso" }) {
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 text-sm font-medium">De quem é</legend>
      <Segmented name="space" defaultValue={defaultSpace} options={[{ value: "meu", label: "Meu" }, { value: "nosso", label: "Nosso" }]} />
      <span className="text-[13px] text-muted-foreground">No Nosso, você e {partnerName} veem e editam.</span>
    </fieldset>
  );
}

export type PlanDefaults = {
  id?: string;
  kind?: PlanKind;
  name?: string;
  mode?: "product" | "type";
  category?: string | null;
  budgetCents?: number | null;
  monthlySavingCents?: number | null;
  dayOfMonth?: number | null;
  weekday?: number | null;
  requirements?: string[];
  alertBelowCents?: number | null;
  link?: { url: string; title: string; priceCents: number | null; store: string; image: string | null } | null;
};

/** Novo plano / Editar plano. The kind decides which fields matter. */
export function PlanForm({ partnerName, defaultSpace, today, defaults = {}, savedCents = 0 }: { partnerName?: string | null; defaultSpace: "meu" | "nosso"; today: string; defaults?: PlanDefaults; savedCents?: number }) {
  const editing = Boolean(defaults.id);
  const [state, action] = useSave<FormState>(editing ? updatePlanAction : createPlanAction);
  const [kind, setKind] = useState<PlanKind>(defaults.kind ?? "big");
  const [mode, setMode] = useState<"product" | "type">(defaults.mode ?? "product");
  const [budget, setBudget] = useState(defaults.budgetCents ? centsToInput(defaults.budgetCents) : defaults.link?.priceCents ? centsToInput(defaults.link.priceCents) : "");
  const [saving, setSaving] = useState(defaults.monthlySavingCents ? centsToInput(defaults.monthlySavingCents) : "");
  const budgetCents = parseBRL(budget);
  const savingCents = parseBRL(saving);
  const ready = kind === "big" && budgetCents && savingCents ? readyMonth(budgetCents - savedCents, savingCents, today) : null;

  return (
    <SaveForm state={state} action={action} className="grid gap-5">
      {editing ? <input type="hidden" name="id" value={defaults.id} /> : null}
      {editing ? (
        <input type="hidden" name="kind" value={kind} />
      ) : (
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-medium">Que tipo de compra?</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {PLAN_KINDS.map((value) => (
              <label key={value} className="relative">
                <input type="radio" name="kind" value={value} checked={kind === value} onChange={() => setKind(value)} className="peer sr-only" />
                <span className={radioCard}>
                  <span className="text-[15px] font-semibold">{PLAN_KIND_ONE[value]}</span>
                  <span className="text-[13px] text-muted-foreground">{PLAN_KIND_HINT[value]}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <Field label="Nome">
        <Input name="name" required maxLength={80} defaultValue={defaults.name ?? defaults.link?.title ?? ""} placeholder={kind === "fixed" ? "Compra do mês no atacado" : kind === "weekly" ? "Feira de sábado" : kind === "unforeseen" ? "Chuveiro elétrico" : "Geladeira"} />
      </Field>

      {kind === "big" || kind === "unforeseen" ? (
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-medium">É um produto certo ou um tipo de produto?</legend>
          <div className="grid grid-cols-2 gap-1 rounded-full bg-muted p-1" role="radiogroup">
            {([["product", "Produto certo"], ["type", "Tipo de produto"]] as const).map(([value, label]) => (
              <label key={value} className="relative">
                <input type="radio" name="mode" value={value} checked={mode === value} onChange={() => setMode(value)} className="peer sr-only" />
                <span className="flex min-h-10 cursor-pointer items-center justify-center rounded-full text-sm font-medium text-muted-foreground peer-checked:bg-card peer-checked:font-semibold peer-checked:text-primary peer-checked:shadow-[0_1px_3px_rgba(18,21,18,0.1)] peer-focus-visible:ring-2 peer-focus-visible:ring-ring">{label}</span>
              </label>
            ))}
          </div>
          <span className="text-[13px] text-muted-foreground">Tipo de produto guarda links de modelos diferentes para comparar. Produto certo junta lojas do mesmo modelo.</span>
        </fieldset>
      ) : (
        <input type="hidden" name="mode" value="product" />
      )}

      {mode === "type" && (kind === "big" || kind === "unforeseen") ? (
        <Field label="O que precisa ter" hint="Separe por vírgula, ex.: 5 bocas, acendimento automático, inox">
          <Input name="requirements" defaultValue={(defaults.requirements ?? []).join(", ")} maxLength={400} />
        </Field>
      ) : null}

      {!editing ? (
        defaults.link ? (
          <div className="grid gap-1 rounded-[12px] bg-muted px-4 py-3 text-sm">
            <input type="hidden" name="link" value={defaults.link.url} />
            <input type="hidden" name="linkTitle" value={defaults.link.title} />
            {defaults.link.priceCents ? <input type="hidden" name="linkPrice" value={centsToInput(defaults.link.priceCents)} /> : null}
            <input type="hidden" name="linkStore" value={defaults.link.store} />
            {defaults.link.image ? <input type="hidden" name="linkImage" value={defaults.link.image} /> : null}
            <span className="font-medium">Primeiro link: {defaults.link.store}</span>
            <span className="truncate text-muted-foreground">{defaults.link.title}{defaults.link.priceCents ? ` · ${formatBRL(defaults.link.priceCents)}` : ""}</span>
          </div>
        ) : kind === "big" || kind === "unforeseen" || kind === "fixed" ? (
          <Field label={mode === "type" ? "Colar link do primeiro modelo (opcional)" : "Colar link do produto (opcional)"} hint="Lemos a página e trazemos nome, foto e preço.">
            <Input name="link" type="url" inputMode="url" placeholder="https://" />
          </Field>
        ) : null
      ) : null}

      <Field label={kind === "fixed" ? "Quanto querem gastar por mês" : kind === "weekly" ? "Quanto querem gastar por semana" : kind === "unforeseen" ? "Quanto deve custar (opcional)" : mode === "type" ? "Até quanto querem gastar (teto)" : "Quanto querem gastar"}>
        <Input name="budget" inputMode="decimal" placeholder="0,00" value={budget} onChange={(e) => setBudget(e.target.value)} required={kind === "fixed" || kind === "weekly"} className="tabular" />
      </Field>

      {kind === "big" ? (
        <Field label="Guardar por mês" hint={ready ? `Com ${formatBRL(savingCents!)} por mês, o valor fica pronto em ${ready}.` : "Quanto separar por mês até a compra."}>
          <Input name="monthlySaving" inputMode="decimal" placeholder="0,00" value={saving} onChange={(e) => setSaving(e.target.value)} className="tabular" />
        </Field>
      ) : null}

      {kind === "fixed" ? (
        <Field label="Dia do mês">
          <Input name="dayOfMonth" type="number" min={1} max={31} defaultValue={defaults.dayOfMonth ?? 5} />
        </Field>
      ) : null}

      {kind === "weekly" ? (
        <Field label="Dia da semana">
          <Select name="weekday" defaultValue={String(defaults.weekday ?? 6)}>
            {WEEKDAY_LABEL.map((label, i) => <option key={label} value={i}>{label}</option>)}
          </Select>
        </Field>
      ) : null}

      <Field label="Categoria (opcional)" hint="Ex.: Mercado, Saúde, Pet, Casa">
        <Input name="category" maxLength={40} defaultValue={defaults.category ?? ""} />
      </Field>

      {editing && kind === "big" ? (
        <Field label="Avisar quando o preço ficar abaixo de (opcional)" hint="O Prumo confere os links uma vez por dia e avisa pelo WhatsApp.">
          <Input name="alertBelow" inputMode="decimal" placeholder="0,00" defaultValue={defaults.alertBelowCents ? centsToInput(defaults.alertBelowCents) : ""} className="tabular" />
        </Field>
      ) : null}

      {!editing && partnerName ? <SpaceChoice partnerName={partnerName} defaultSpace={defaultSpace} /> : <input type="hidden" name="space" value={defaultSpace} />}

      <FormMessage state={state} />
      <SubmitButton goes="inner" pendingText={editing ? "Salvando…" : "Criando…"} className="w-full">{editing ? "Salvar plano" : "Criar plano"}</SubmitButton>
    </SaveForm>
  );
}

export type LinkTarget = { id: string; name: string; mode: "product" | "type"; kind: PlanKind; links: number; cheapestCents: number | null; space?: "meu" | "nosso" };

/** "Salvar link": check what the page said, then pick the plan. */
export function SaveLinkForm({ url, title, priceCents, store, image, targets, fetched }: { url: string; title: string | null; priceCents: number | null; store: string; image: string | null; targets: LinkTarget[]; fetched: boolean }) {
  const [state, action] = useSave<FormState>(saveLinkAction);
  const [target, setTarget] = useState(targets[0]?.id ?? "new");
  const same = targets.filter((t) => t.mode === "product");
  const types = targets.filter((t) => t.mode === "type");
  return (
    <SaveForm state={state} action={action} className="grid gap-5">
      <input type="hidden" name="url" value={url} />
      <input type="hidden" name="store" value={store} />
      {image ? <input type="hidden" name="image" value={image} /> : null}
      <p className="text-[13px] text-muted-foreground">
        {fetched ? "Lemos a página e trouxemos o que ela diz do produto. Confira antes de salvar." : `A ${store} não deixou ler a página agora. Escreva o nome e o preço.`}
      </p>
      <Field label="Nome do produto">
        <Input name="title" required maxLength={160} defaultValue={title ?? ""} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Preço">
          <Input name="price" inputMode="decimal" placeholder="0,00" defaultValue={priceCents ? centsToInput(priceCents) : ""} className="tabular" />
        </Field>
        <Field label="Condição (opcional)">
          <Input name="priceNote" maxLength={120} placeholder="12x · frete grátis" />
        </Field>
      </div>
      <Field label="Detalhes do modelo (opcional)">
        <Input name="details" maxLength={160} placeholder="Forno 90 L · acendimento automático" />
      </Field>

      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">Onde salvar</legend>
        {[...same.map((t) => ({ t, label: "Mesmo produto", hint: `Vira o ${t.links + 1}º link do mesmo produto.${t.cheapestCents ? ` Hoje o menor preço é ${formatBRL(t.cheapestCents)}.` : ""}` })), ...types.map((t) => ({ t, label: "Como opção de um tipo de produto", hint: `Compara com ${t.links} ${t.links === 1 ? "modelo" : "modelos"} salvos.` }))].map(({ t, label, hint }) => (
          <label key={t.id} className="relative">
            <input type="radio" name="planId" value={t.id} checked={target === t.id} onChange={() => setTarget(t.id)} className="peer sr-only" />
            <span className={radioCard}>
              <span className="text-[15px] font-semibold">{t.name}{t.space ? <span className="font-normal text-muted-foreground"> · {t.space === "nosso" ? "Nosso" : "Meu"}</span> : null}</span>
              <span className="text-[13px] text-muted-foreground">{label} · {hint}</span>
            </span>
          </label>
        ))}
        <label className="relative">
          <input type="radio" name="planId" value="new" checked={target === "new"} onChange={() => setTarget("new")} className="peer sr-only" />
          <span className={radioCard}>
            <span className="text-[15px] font-semibold">Novo plano de compra</span>
            <span className="text-[13px] text-muted-foreground">Escolha se é fixa, semanal, imprevisto ou grande</span>
          </span>
        </label>
      </fieldset>
      <p className="text-[13px] text-muted-foreground">O Prumo confere o preço deste link uma vez por dia e avisa quando ele cair.</p>
      <FormMessage state={state} />
      <SubmitButton goes="inner" className="w-full">{target === "new" ? "Continuar" : `Salvar no plano ${targets.find((t) => t.id === target)?.name ?? ""}`}</SubmitButton>
    </SaveForm>
  );
}

export function EditLinkForm({ id, title, priceCents, priceNote, details }: { id: string; title: string; priceCents: number | null; priceNote: string | null; details: string | null }) {
  const [state, action] = useSave<FormState>(updateLinkAction);
  return (
    <SaveForm state={state} action={action} className="grid gap-4">
      <input type="hidden" name="id" value={id} />
      <Field label="Nome">
        <Input name="title" required maxLength={160} defaultValue={title} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Preço">
          <Input name="price" inputMode="decimal" defaultValue={priceCents ? centsToInput(priceCents) : ""} className="tabular" />
        </Field>
        <Field label="Condição">
          <Input name="priceNote" maxLength={120} defaultValue={priceNote ?? ""} />
        </Field>
      </div>
      <Field label="Detalhes do modelo">
        <Input name="details" maxLength={160} defaultValue={details ?? ""} />
      </Field>
      <FormMessage state={state} />
      <SubmitButton goes="inner" className="w-full">Salvar</SubmitButton>
    </SaveForm>
  );
}

export function SavingForm({ planId }: { planId: string }) {
  const [state, action] = useSave<FormState>(addSavingAction);
  return (
    <SaveForm state={state} action={action} className="grid gap-2">
      <input type="hidden" name="planId" value={planId} />
      <div className="flex gap-2">
        <Input name="amount" inputMode="decimal" placeholder="Valor guardado" aria-label="Valor guardado" required className="tabular" />
        <SubmitButton variant="outline" pendingText="…" className="shrink-0">Guardei</SubmitButton>
      </div>
      <FormMessage state={state} />
    </SaveForm>
  );
}

export function ReserveForm({ balanceCents, targetCents, monthlyCents }: { balanceCents: number; targetCents: number | null; monthlyCents: number | null }) {
  const [state, action] = useSave<FormState>(saveReserveAction);
  return (
    <SaveForm state={state} action={action} className="grid gap-4">
      <Field label="Quanto já tem guardado">
        <Input name="balance" inputMode="decimal" defaultValue={balanceCents ? centsToInput(balanceCents) : ""} placeholder="0,00" className="tabular" />
      </Field>
      <Field label="Quanto querem ter na reserva (opcional)">
        <Input name="target" inputMode="decimal" defaultValue={targetCents ? centsToInput(targetCents) : ""} placeholder="0,00" className="tabular" />
      </Field>
      <Field label="Quanto guardar por mês (opcional)" hint="Entra no planejado do mês.">
        <Input name="monthly" inputMode="decimal" defaultValue={monthlyCents ? centsToInput(monthlyCents) : ""} placeholder="0,00" className="tabular" />
      </Field>
      <FormMessage state={state} />
      <SubmitButton goes="tab" className="w-full">Salvar reserva</SubmitButton>
    </SaveForm>
  );
}

export function ListForm({ kind, partnerName, defaultSpace, plans }: { kind: "market" | "diverse"; partnerName?: string | null; defaultSpace: "meu" | "nosso"; plans: Array<{ id: string; name: string }> }) {
  const [state, action] = useSave<FormState>(createListAction);
  return (
    <SaveForm state={state} action={action} className="grid gap-5">
      <input type="hidden" name="kind" value={kind} />
      <Field label="Nome">
        <Input name="name" required maxLength={80} placeholder={kind === "market" ? "Lista do mês · atacado" : "Enxoval da casa nova"} />
      </Field>
      {kind === "market" ? (
        <Field label="Plano ligado (opcional)" hint="O débito da compra conta para esse plano.">
          <Select name="planId" defaultValue={plans[0]?.id ?? ""}>
            <option value="">Nenhum</option>
            {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </Field>
      ) : (
        <>
          <Field label="Orçamento (opcional)">
            <Input name="budget" inputMode="decimal" placeholder="0,00" className="tabular" />
          </Field>
          <Field label="Observação (opcional)">
            <Input name="note" maxLength={120} placeholder="Mudança em fevereiro" />
          </Field>
        </>
      )}
      {partnerName ? <SpaceChoice partnerName={partnerName} defaultSpace={defaultSpace} /> : <input type="hidden" name="space" value="meu" />}
      {partnerName && kind === "diverse" ? (
        <label className="flex items-start gap-3 rounded-[12px] border border-border bg-card px-4 py-3">
          <input type="checkbox" name="surprise" className="mt-1 size-4 accent-[#1D4D3F]" />
          <span className="grid gap-0.5">
            <span className="text-[15px] font-medium">Modo surpresa</span>
            <span className="text-[13px] text-muted-foreground">No Nosso, {partnerName} não vê esta lista, nem que ela existe.</span>
          </span>
        </label>
      ) : null}
      <FormMessage state={state} />
      <SubmitButton goes="inner" className="w-full">Criar lista</SubmitButton>
    </SaveForm>
  );
}

export function AddItemForm({ listId, sections, kind }: { listId: string; sections: string[]; kind: "market" | "diverse" }) {
  const [state, action] = useSave<FormState>(addItemAction);
  const [more, setMore] = useState(false);
  return (
    <SaveForm state={state} action={action} className="grid gap-2">
      <input type="hidden" name="listId" value={listId} />
      <div className="flex gap-2">
        <Input name="name" required maxLength={400} placeholder={kind === "market" ? "Adicionar item (ou vários, separados por vírgula)" : "Adicionar item ou colar link"} aria-label="Novo item" />
        <SubmitButton pendingText="…" className="shrink-0">Adicionar</SubmitButton>
      </div>
      {more ? (
        <div className="grid grid-cols-3 gap-2">
          <Input name="quantity" maxLength={40} placeholder="Qtd. (2 pacotes)" aria-label="Quantidade" />
          <Input name="section" maxLength={40} placeholder="Seção" aria-label="Seção" list={`sections-${listId}`} />
          <Input name="estimate" inputMode="decimal" placeholder="≈ R$" aria-label="Preço estimado" className="tabular" />
          <datalist id={`sections-${listId}`}>{sections.map((s) => <option key={s} value={s} />)}</datalist>
        </div>
      ) : (
        <button type="button" onClick={() => setMore(true)} className="justify-self-start text-sm font-medium text-primary">+ quantidade, seção e preço</button>
      )}
      <FormMessage state={state} />
    </SaveForm>
  );
}

export type ItemDefaults = { id: string; name: string; section: string | null; quantity: string | null; estimateCents: number | null; url: string | null; status: ItemStatus; priceCents: number | null; boughtBy: string | null; note: string | null; on: string };
type ItemStatus = "todo" | "bought" | "gift";

/** "Editar item" of a miscellaneous list. What is asked about the purchase follows its situation. */
export function EditItemForm({ item, sections, people, today }: { item: ItemDefaults; sections: string[]; people: Array<{ value: string; label: string }>; today: string }) {
  const [state, action] = useSave<FormState>(updateItemAction);
  const [status, setStatus] = useState<ItemStatus>(item.status);
  const reais = (cents: number | null) => (cents ? centsToInput(cents) : "");
  return (
    <SaveForm state={state} action={action} className="grid gap-5">
      <input type="hidden" name="id" value={item.id} />
      <Field label="Nome"><Input name="name" required maxLength={120} defaultValue={item.name} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Seção">
          <Input name="section" maxLength={40} defaultValue={item.section ?? ""} placeholder="Cozinha" list="item-sections" autoComplete="off" />
          <datalist id="item-sections">{sections.map((s) => <option key={s} value={s} />)}</datalist>
        </Field>
        <Field label="Quantidade"><Input name="quantity" maxLength={40} defaultValue={item.quantity ?? ""} placeholder="2 jogos" /></Field>
      </div>
      <Field label="Preço estimado"><Input name="estimate" inputMode="decimal" defaultValue={reais(item.estimateCents)} placeholder="0,00" className="tabular" /></Field>
      <Field label="Link"><Input name="url" inputMode="url" maxLength={2000} defaultValue={item.url ?? ""} placeholder="https://" /></Field>
      <fieldset className="grid gap-2" onChange={(event) => setStatus((event.target as unknown as HTMLInputElement).value as ItemStatus)}>
        <legend className="mb-2 text-sm font-medium">Situação</legend>
        <Segmented name="status" defaultValue={item.status} options={[{ value: "todo", label: "Falta" }, { value: "bought", label: "Comprado" }, { value: "gift", label: "Presente" }]} />
      </fieldset>
      {status === "bought" ? (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Quanto pagou"><Input name="price" inputMode="decimal" defaultValue={reais(item.priceCents)} placeholder="0,00" className="tabular" /></Field>
          <Field label="Comprado em"><Input type="date" name="on" required max={today} defaultValue={item.on} className="px-3" /></Field>
        </div>
      ) : null}
      {status === "bought" && people.length > 1 ? (
        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium">Quem comprou</legend>
          <Segmented name="boughtBy" defaultValue={item.boughtBy ?? people[0].value} options={people} />
        </fieldset>
      ) : null}
      {status === "gift" ? (
        <div className="grid grid-cols-2 gap-3">
          <Field label="De quem foi"><Input name="note" maxLength={80} defaultValue={item.note ?? ""} placeholder="Tia Lúcia" /></Field>
          <Field label="Ganhamos em"><Input type="date" name="on" required max={today} defaultValue={item.on} className="px-3" /></Field>
        </div>
      ) : null}
      <FormMessage state={state} />
      <SubmitButton goes="inner" className="w-full">Salvar item</SubmitButton>
    </SaveForm>
  );
}

export function RepeatListButton({ listId, label }: { listId: string; label: string }) {
  const [state, action] = useSave<FormState>(repeatListAction);
  return (
    <SaveForm state={state} action={action} className="grid gap-2">
      <input type="hidden" name="listId" value={listId} />
      <SubmitButton variant="outline" pendingText="Repetindo…" className="w-full">{label}</SubmitButton>
      <FormMessage state={state} />
    </SaveForm>
  );
}

export type DebitOption = { id: string; amount_cents: number; transaction_date: string; merchant: string | null; dateLabel: string };

/** "Ligar débito à lista": pick the debit, decide where each left-out item goes. */
export function LinkDebitForm({ listId, debits, estimateCents, leftovers, targets }: { listId: string; debits: DebitOption[]; estimateCents: number; leftovers: Array<{ id: string; name: string; estimateCents: number | null }>; targets: Array<{ id: string; name: string }> }) {
  const [state, action] = useSave<FormState>(linkListDebitAction);
  const [chosen, setChosen] = useState(debits[0]?.id ?? "");
  const debit = debits.find((d) => d.id === chosen);
  const diff = debit ? debit.amount_cents - estimateCents : null;
  return (
    <SaveForm state={state} action={action} className="grid gap-5">
      <input type="hidden" name="listId" value={listId} />
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">{debits.length > 0 ? "É este o débito da compra?" : "Nenhum débito parecido nas últimas semanas."}</legend>
        {debits.map((d, i) => (
          <label key={d.id} className="relative">
            <input type="radio" name="transactionId" value={d.id} checked={chosen === d.id} onChange={() => setChosen(d.id)} className="peer sr-only" />
            <span className={cn(radioCard, "flex-row items-center justify-between gap-3")}>
              <span className="grid min-w-0 gap-0.5">
                <span className="truncate text-[15px] font-semibold">{d.merchant ?? "Débito"}</span>
                <span className="text-[13px] text-muted-foreground">{d.dateLabel}{i === 0 ? " · mais parecido" : ""}</span>
              </span>
              <span className="tabular text-[15px] font-medium">{formatBRL(d.amount_cents)}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {debit ? (
        <dl className="grid gap-1.5 rounded-[12px] bg-muted px-4 py-3 text-sm">
          <div className="flex justify-between"><dt className="text-muted-foreground">Estimado na lista</dt><dd className="tabular">{formatBRL(estimateCents)}</dd></div>
          <div className="flex justify-between"><dt className="text-muted-foreground">Pago</dt><dd className="tabular">{formatBRL(debit.amount_cents)}</dd></div>
          <div className="flex justify-between font-medium"><dt>Diferença</dt><dd className="tabular">{diff! > 0 ? "+" : diff! < 0 ? "−" : ""}{formatBRL(Math.abs(diff!))}</dd></div>
        </dl>
      ) : null}

      {leftovers.length > 0 ? (
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-medium">{leftovers.length} {leftovers.length === 1 ? "item ficou" : "itens ficaram"} de fora</legend>
          <span className="text-[13px] text-muted-foreground">Escolha em qual lista cada um entra.</span>
          <ul className="divide-y divide-border overflow-hidden rounded-[12px] border border-border bg-card">
            {leftovers.map((item) => (
              <li key={item.id} className="flex items-center gap-3 px-4 py-2.5">
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <span className="truncate text-[15px]">{item.name}</span>
                  {item.estimateCents ? <span className="tabular text-[13px] text-muted-foreground">≈ {formatBRL(item.estimateCents)}</span> : null}
                </span>
                <Select name={`move:${item.id}`} defaultValue={targets[0]?.id ?? ""} aria-label={`Para onde vai ${item.name}`} className="min-h-10 w-40 text-sm">
                  <option value="">Tirar da lista</option>
                  {targets.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </Select>
              </li>
            ))}
          </ul>
        </fieldset>
      ) : null}

      <p className="text-[13px] text-muted-foreground">A lista fica salva junto do débito: dá para abrir e ver o que foi comprado.</p>
      <FormMessage state={state} />
      <SubmitButton goes="inner" className="w-full">Ligar e salvar</SubmitButton>
    </SaveForm>
  );
}
