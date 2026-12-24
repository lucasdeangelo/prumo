"use client";

import * as React from "react";

import { createPlanningAction } from "@/app/(app)/plans/actions";
import { CheckIcon } from "@/components/app/icons";
import { ActionForm, Toggle } from "@/components/app/planning-form";
import { Field, Input, Segmented, SubmitButton } from "@/components/ui/form";
import { formatBRL, parseBRL } from "@/lib/domain/money";
import { KIND_HINT, KIND_ONE, monthWord, PLANNING_KINDS, savingPlan, TEMPLATES, templateItems, type PlanningKind } from "@/lib/domain/planning";

const onByDefault = (kind: PlanningKind) => TEMPLATES[kind].filter((t) => t.on).map((t) => t.id);
const NAME_HINT: Record<PlanningKind, string> = { trip: "Viagem de aniversário", event: "Casamento da Bia", party: "Chá de casa nova" };

export function NewPlanningForm({ today, partnerName, space, canSave }: { today: string; partnerName: string | null; space: "meu" | "nosso"; canSave: boolean }) {
  const [kind, setKind] = React.useState<PlanningKind>("trip");
  const [chosen, setChosen] = React.useState<string[]>(onByDefault("trip"));
  const [start, setStart] = React.useState("");
  const [end, setEnd] = React.useState("");
  const [budget, setBudget] = React.useState("");
  const count = templateItems(kind, chosen, start || today, today).length;
  const plan = savingPlan(parseBRL(budget), start || null, today);

  return (
    <ActionForm action={createPlanningAction} className="gap-5">
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">{partnerName ? "O que vocês estão planejando?" : "O que você está planejando?"}</legend>
        {PLANNING_KINDS.map((k) => (
          <label key={k} className="flex min-h-14 cursor-pointer items-center gap-3 rounded-[12px] border-[1.5px] border-border bg-card px-4 py-3 has-checked:border-primary has-checked:bg-[#f2f6f4] has-focus-visible:ring-2 has-focus-visible:ring-ring">
            <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => { setKind(k); setChosen(onByDefault(k)); }} className="peer sr-only" />
            <span aria-hidden="true" className="size-5 shrink-0 rounded-full border-[1.5px] border-[#c9ccc6] bg-card peer-checked:border-[6px] peer-checked:border-primary" />
            <span className="min-w-0">
              <span className="block text-[15px] font-medium">{KIND_ONE[k]}</span>
              <span className="block text-[13px] text-muted-foreground">{KIND_HINT[k]}</span>
            </span>
          </label>
        ))}
      </fieldset>

      <Field label="Nome"><Input name="name" required maxLength={80} placeholder={NAME_HINT[kind]} autoComplete="off" /></Field>
      <Field label="Destino ou endereço"><Input name="place" maxLength={160} placeholder={kind === "trip" ? "Salvador, BA" : "Rua, número e cidade"} autoComplete="off" /></Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label={kind === "trip" ? "Ida" : "Data"}>
          <Input type="date" name="startsOn" required value={start} onChange={(e) => { setStart(e.target.value); if (end && end < e.target.value) setEnd(e.target.value); }} className="px-3" />
        </Field>
        {kind === "trip" ? (
          <Field key="endsOn" label="Volta"><Input type="date" name="endsOn" required min={start || undefined} value={end} onChange={(e) => setEnd(e.target.value)} className="px-3" /></Field>
        ) : (
          <Field key="startTime" label="Horário"><Input type="time" name="startTime" className="px-3" /></Field>
        )}
      </div>
      <Field label="Orçamento" hint="Opcional. O roteiro e o checklist somam contra ele."><Input name="budget" inputMode="decimal" placeholder="10.000,00" value={budget} onChange={(e) => setBudget(e.target.value)} /></Field>

      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">Começar com um checklist pronto</legend>
        <div className="flex flex-wrap gap-2">
          {TEMPLATES[kind].map((t) => (
            <label key={t.id} className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-card px-4 text-[13px] font-medium has-checked:border-foreground has-checked:bg-foreground has-checked:text-background has-focus-visible:ring-2 has-focus-visible:ring-ring">
              <input type="checkbox" name="template" value={t.id} checked={chosen.includes(t.id)} onChange={(e) => setChosen(e.target.checked ? [...chosen, t.id] : chosen.filter((c) => c !== t.id))} className="sr-only" />
              {chosen.includes(t.id) ? <CheckIcon className="size-3.5" strokeWidth={2.4} /> : null}
              {t.label}
            </label>
          ))}
        </div>
        <p aria-live="polite" className="text-[13px] text-muted-foreground">
          {count === 0 ? "O checklist começa vazio." : `${count} ${count === 1 ? "item sugerido" : "itens sugeridos"}. Dá para editar, apagar e adicionar depois.`}
        </p>
      </fieldset>

      {canSave ? (
        <div className="rounded-2xl border border-border bg-card px-4 py-2">
          <Toggle
            name="withGoal"
            disabled={!plan}
            label="Criar meta para juntar o dinheiro"
            hint={plan ? `${formatBRL(plan.monthlyCents)} por mês até ${monthWord(plan.deadline)}` : start && parseBRL(budget) ? "A data está próxima demais para uma meta mensal." : "Preencha a data e o orçamento."}
          />
        </div>
      ) : null}

      {partnerName ? (
        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium">De quem é</legend>
          <Segmented name="space" defaultValue={space} options={[{ value: "meu", label: "Meu" }, { value: "nosso", label: "Nosso" }]} />
          <span className="text-[13px] text-muted-foreground">No Nosso, você e {partnerName} veem e editam.</span>
        </fieldset>
      ) : <input type="hidden" name="space" value="meu" />}

      <SubmitButton goes="inner" pendingText="Criando…">Criar planejamento</SubmitButton>
    </ActionForm>
  );
}
