"use client";

import {
  addGuestAction,
  addLinkAction,
  addPaymentAction,
  addQuoteAction,
  linkPaymentAction,
  payPaymentAction,
  saveDayAction,
  saveItemAction,
  saveStopAction,
  updatePlanningAction,
} from "@/app/(app)/plans/actions";
import { Money } from "@/components/app/money";
import { ActionForm, Textarea, Toggle } from "@/components/app/planning-form";
import { Field, Input, Segmented, Select, SubmitButton } from "@/components/ui/form";
import type { Planning, PlanningDebit, PlanningItem, PlanningStop } from "@/lib/application/planning";
import { formatDayShort } from "@/lib/domain/dates";
import { centsToInput } from "@/lib/domain/money";
import { timeLabel } from "@/lib/domain/planning";

type Option = { id: string; name: string };
const reais = (cents: number | null | undefined) => (cents ? centsToInput(cents) : "");

export function EditPlanningForm({ planning, goals, lists }: { planning: Planning; goals: Option[]; lists: Option[] }) {
  const trip = planning.kind === "trip";
  return (
    <ActionForm action={updatePlanningAction} hidden={{ id: planning.id }} className="gap-5">
      <Field label="Nome"><Input name="name" required maxLength={80} defaultValue={planning.name} /></Field>
      <Field label="Destino ou endereço"><Input name="place" maxLength={160} defaultValue={planning.place ?? ""} /></Field>
      <Field label="Detalhe" hint="Aparece no cartão, como “na casa nova” ou “padrinhos”."><Input name="note" maxLength={80} defaultValue={planning.note ?? ""} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={trip ? "Ida" : "Começa em"}><Input type="date" name="startsOn" required defaultValue={planning.starts_on} className="px-3" /></Field>
        <Field label={trip ? "Volta" : "Termina em"}><Input type="date" name="endsOn" required defaultValue={planning.ends_on} className="px-3" /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Horário"><Input type="time" name="startTime" defaultValue={timeLabel(planning.start_time) ?? ""} className="px-3" /></Field>
        <Field label="Orçamento"><Input name="budget" inputMode="decimal" defaultValue={reais(planning.budget_cents)} placeholder="10.000,00" /></Field>
      </div>
      <Field label="Meta" hint={goals.length === 0 ? "Você ainda não tem metas neste espaço." : "Mostra quanto já foi guardado."}>
        <Select name="goalId" defaultValue={planning.goal_id ?? ""}>
          <option value="">Sem meta</option>
          {goals.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </Select>
      </Field>
      <Field label="Lista de compras" hint={lists.length === 0 ? "Crie uma lista em Compras para ligar aqui." : "Uma lista de presentes ou do que falta comprar."}>
        <Select name="shoppingListId" defaultValue={planning.shopping_list_id ?? ""}>
          <option value="">Sem lista</option>
          {lists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </Select>
      </Field>
      <SubmitButton goes="inner">Salvar</SubmitButton>
    </ActionForm>
  );
}

export function DayForm({ planningId, day, title, note }: { planningId: string; day: string; title: string | null; note: string | null }) {
  return (
    <ActionForm action={saveDayAction} hidden={{ planning: planningId, day }}>
      <Field label="Título do dia"><Input name="title" maxLength={80} defaultValue={title ?? ""} placeholder="Pelourinho e centro histórico" /></Field>
      <Field label="Observação"><Input name="note" maxLength={80} defaultValue={note ?? ""} placeholder="4,2 km a pé" /></Field>
      <SubmitButton variant="secondary">Salvar dia</SubmitButton>
    </ActionForm>
  );
}

export function StopForm({ planningId, day, stop, days }: { planningId: string; day: string; stop?: PlanningStop; days: Array<{ day: string; label: string }> }) {
  return (
    <ActionForm action={saveStopAction} hidden={{ planning: planningId, id: stop?.id }} className="gap-5">
      <Field label="Nome"><Input name="title" required maxLength={100} defaultValue={stop?.title} placeholder="Almoço no Pelourinho" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Dia">
          <Select name="day" defaultValue={stop?.day ?? day}>
            {days.map((d) => <option key={d.day} value={d.day}>{d.label}</option>)}
          </Select>
        </Field>
        <Field label="Horário"><Input type="time" name="atTime" defaultValue={timeLabel(stop?.at_time ?? null) ?? ""} className="px-3" /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Tipo">
          <Input name="category" list="stop-kinds" maxLength={40} defaultValue={stop?.category ?? ""} placeholder="Restaurante" />
          <datalist id="stop-kinds">
            {["Voo", "Hospedagem", "Restaurante", "Passeio", "Passeio a pé", "Transporte", "Praia", "Compras", "Cerimônia"].map((k) => <option key={k} value={k} />)}
          </datalist>
        </Field>
        <Field label="Duração (min)"><Input name="durationMin" inputMode="numeric" defaultValue={stop?.duration_min ?? ""} placeholder="120" /></Field>
      </div>
      <Field label="Endereço" hint="Sem endereço, a parada aparece como “A definir”."><Input name="address" maxLength={200} defaultValue={stop?.address ?? ""} /></Field>
      <Field label="Custo" hint="Entra no orçamento."><Input name="cost" inputMode="decimal" defaultValue={reais(stop?.cost_cents)} placeholder="180,00" /></Field>
      <Toggle name="estimated" label="Valor estimado" hint="Aparece com ≈" defaultChecked={stop?.estimated} />
      <Field label="Reserva"><Input name="reservation" maxLength={80} defaultValue={stop?.reservation ?? ""} placeholder="Reserva para 2 às 12:30" /></Field>
      <Field label="Dica"><Input name="tip" maxLength={160} defaultValue={stop?.tip ?? ""} placeholder="Chegar cedo: a fila cresce depois das 10h" /></Field>
      <Field label="Nota"><Textarea name="note" rows={3} maxLength={500} defaultValue={stop?.note ?? ""} /></Field>
      <SubmitButton goes="inner">{stop ? "Salvar" : "Adicionar parada"}</SubmitButton>
    </ActionForm>
  );
}

export function ItemForm({ planningId, item, category, categories, crew }: { planningId: string; item?: PlanningItem; category?: string; categories: string[]; crew: Option[] }) {
  return (
    <ActionForm action={saveItemAction} hidden={{ planning: planningId, id: item?.id }} className="gap-5">
      <Field label="Nome"><Input name="title" required maxLength={100} defaultValue={item?.title} placeholder="Hotel" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Grupo">
          <Input name="category" list="item-groups" maxLength={40} defaultValue={item?.category ?? category ?? ""} placeholder="Reservas" />
          <datalist id="item-groups">{categories.map((c) => <option key={c} value={c} />)}</datalist>
        </Field>
        <Field label="Fazer até"><Input type="date" name="dueOn" defaultValue={item?.due_on ?? ""} className="px-3" /></Field>
      </div>
      {crew.length > 1 ? (
        <Field label="Quem cuida">
          <Select name="responsibleId" defaultValue={item?.responsible_id ?? ""}>
            <option value="">Os dois</option>
            {crew.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
      ) : null}
      <Field label="Valor total" hint="Deixe vazio se não tem custo."><Input name="amount" inputMode="decimal" defaultValue={reais(item?.amount_cents)} placeholder="3.360,00" /></Field>
      <Toggle name="estimated" label="Valor estimado" hint="Aparece com ≈" defaultChecked={item?.estimated} />
      <fieldset className="grid gap-1.5">
        <legend className="mb-1.5 text-sm font-medium">Conta do valor</legend>
        <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,0.7fr)] gap-2">
          <Input name="unitLabel" aria-label="O que se repete" maxLength={40} defaultValue={item?.unit_label ?? ""} placeholder="Diária" />
          <Input name="unit" aria-label="Valor de cada" inputMode="decimal" defaultValue={reais(item?.unit_cents)} placeholder="560,00" />
          <Input name="unitCount" aria-label="Quantidade" inputMode="numeric" defaultValue={item?.unit_count ?? ""} placeholder="6" />
        </div>
        <span className="text-[13px] text-muted-foreground">Opcional: “Diária R$ 560 × 6”.</span>
      </fieldset>
      <Field label="Endereço"><Input name="address" maxLength={200} defaultValue={item?.address ?? ""} /></Field>
      <Field label="Sobre o endereço"><Input name="addressNote" maxLength={160} defaultValue={item?.address_note ?? ""} placeholder="Check-in 14:00 · check-out 12:00" /></Field>
      <Field label="Notas"><Textarea name="note" rows={4} maxLength={1000} defaultValue={item?.note ?? ""} /></Field>
      <SubmitButton goes="inner">{item ? "Salvar" : "Adicionar item"}</SubmitButton>
    </ActionForm>
  );
}

export function PaymentForm({ itemId, amountCents, today }: { itemId: string; amountCents: number | null; today: string }) {
  return (
    <ActionForm action={addPaymentAction} hidden={{ item: itemId }} clearOnOk>
      <Field label="Nome"><Input name="label" maxLength={60} placeholder="Sinal, restante no check-in…" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Valor total"><Input name="amount" required inputMode="decimal" defaultValue={reais(amountCents)} placeholder="1.008,00" /></Field>
        <Field label="Parcelas"><Input name="count" inputMode="numeric" defaultValue="1" /></Field>
      </div>
      <Field label="Vence em" hint="Com mais de uma parcela, uma por mês a partir desta data."><Input type="date" name="dueOn" defaultValue={today} className="px-3" /></Field>
      <Toggle name="paid" label="Já paguei" hint="Marca como pago por você." />
      <SubmitButton variant="secondary">Adicionar pagamento</SubmitButton>
    </ActionForm>
  );
}

export function PayForm({ paymentId, today, me, crew }: { paymentId: string; today: string; me: string; crew: Option[] }) {
  return (
    <ActionForm action={payPaymentAction} hidden={{ id: paymentId, paidBy: crew.length > 1 ? undefined : me }}>
      {crew.length > 1 ? (
        <fieldset className="grid gap-1.5">
          <legend className="mb-1.5 text-sm font-medium">Quem pagou</legend>
          <Segmented name="paidBy" defaultValue={me} options={crew.map((c) => ({ value: c.id, label: c.name }))} />
        </fieldset>
      ) : null}
      <Field label="Pago em"><Input type="date" name="paidOn" required defaultValue={today} className="px-3" /></Field>
      <SubmitButton>Marcar como paga</SubmitButton>
    </ActionForm>
  );
}

export function LinkDebitForm({ planningId, itemId, paymentId, debits }: { planningId: string; itemId: string; paymentId: string; debits: PlanningDebit[] }) {
  return (
    <ActionForm action={linkPaymentAction} hidden={{ planning: planningId, item: itemId, payment: paymentId }}>
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">Qual débito pagou?</legend>
        {debits.map((d, i) => (
          <label key={d.id} className="flex min-h-14 cursor-pointer items-center gap-3 rounded-[12px] border-[1.5px] border-border bg-card px-4 py-3 has-checked:border-primary has-checked:bg-[#f2f6f4] has-focus-visible:ring-2 has-focus-visible:ring-ring">
            <input type="radio" name="transaction" value={d.id} required defaultChecked={i === 0} className="peer sr-only" />
            <span aria-hidden="true" className="size-5 shrink-0 rounded-full border-[1.5px] border-[#c9ccc6] bg-card peer-checked:border-[6px] peer-checked:border-primary" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-medium">{d.merchant ?? "Sem descrição"}</span>
              <span className="block text-[13px] text-muted-foreground">{formatDayShort(d.transaction_date)}</span>
            </span>
            <span className="tabular text-[14px] font-medium">− <Money cents={d.amount_cents} /></span>
          </label>
        ))}
      </fieldset>
      <SubmitButton pendingText="Ligando…">Ligar ao pagamento</SubmitButton>
    </ActionForm>
  );
}

export function QuoteForm({ itemId }: { itemId: string }) {
  return (
    <ActionForm action={addQuoteAction} hidden={{ item: itemId }} clearOnOk>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Fornecedor"><Input name="supplier" required maxLength={60} placeholder="Sabor da Vila" /></Field>
        <Field label="Valor"><Input name="amount" required inputMode="decimal" placeholder="980,00" /></Field>
      </div>
      <SubmitButton variant="secondary">Adicionar orçamento</SubmitButton>
    </ActionForm>
  );
}

export function LinkForm({ itemId, stopId }: { itemId?: string; stopId?: string }) {
  return (
    <ActionForm action={addLinkAction} hidden={{ item: itemId, stop: stopId }} clearOnOk>
      <Field label="Link"><Input name="url" type="url" required maxLength={2000} placeholder="https://" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Título"><Input name="title" maxLength={160} placeholder="Reserva" /></Field>
        <Field label="Detalhe"><Input name="note" maxLength={120} placeholder="Código ABC123" /></Field>
      </div>
      <SubmitButton variant="secondary">Salvar link</SubmitButton>
    </ActionForm>
  );
}

export function GuestForm({ planningId }: { planningId: string }) {
  return (
    <ActionForm action={addGuestAction} hidden={{ planning: planningId }} clearOnOk>
      <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-3">
        <Field label="Convidado"><Input name="name" required maxLength={80} placeholder="Tia Lúcia e família" /></Field>
        <Field label="Pessoas"><Input name="people" inputMode="numeric" defaultValue="1" /></Field>
      </div>
      <SubmitButton variant="secondary">Adicionar convidado</SubmitButton>
    </ActionForm>
  );
}
