// Forms of Planejamentos (components/app/planning-forms.tsx on the web), posting to the same server actions.
import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { formatDayShort } from "@domain/dates";
import { centsToInput, formatBRL } from "@domain/money";
import { timeLabel } from "@domain/planning";
import { router } from "expo-router";
import { useState } from "react";
import { Platform, View } from "react-native";

import { useAction } from "@/lib/query";

import { Pair, useFields } from "./forms";
import { Button, DateInput, Field, FormMessage, Input, Press, RadioCard, Row, Segmented, Select, Stack, ToggleRow, Txt } from "./kit";
import { crewOptions, type Crew, type Debit, type Item, type Planning, type Stop } from "./planning";
import { colors, radius } from "./theme";

const reais = (cents: number | null | undefined) => (cents ? centsToInput(cents) : "");
type Named = { id: string; name: string };

/** <input type="time">: the platform clock on Android, typed as HH:MM elsewhere. Can be emptied. */
export function TimeInput({ value, onChange, label = "Horário" }: { value: string; onChange: (value: string) => void; label?: string }) {
  if (Platform.OS !== "android") return <Input value={value} onChangeText={onChange} placeholder="15:00" maxLength={5} accessibilityLabel={label} keyboardType="numbers-and-punctuation" />;
  const open = () => {
    const [h, m] = (value || "12:00").split(":").map(Number);
    const at = new Date();
    at.setHours(h, m, 0, 0);
    DateTimePickerAndroid.open({
      value: at,
      mode: "time",
      is24Hour: true,
      onChange: (event, date) => {
        if (event.type === "set" && date) onChange(`${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`);
      },
    });
  };
  return (
    <View>
      <Press onPress={open} label={label} style={{ minHeight: 48, justifyContent: "center", borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, paddingHorizontal: 14 }}>
        <Txt size={16} tabular color={value ? colors.foreground : colors.mutedForeground}>{value || "Sem horário"}</Txt>
      </Press>
      {value ? <Clear onPress={() => onChange("")} /> : null}
    </View>
  );
}

const Clear = ({ onPress }: { onPress: () => void }) => (
  <Press onPress={onPress} style={{ minHeight: 36, justifyContent: "center", alignSelf: "flex-start" }}><Txt size={13} weight="medium" color={colors.primary}>Limpar</Txt></Press>
);

function OptionalDate({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  return (
    <View>
      <DateInput value={value} onChange={onChange} label={label} placeholder="Sem data" />
      {value ? <Clear onPress={() => onChange("")} /> : null}
    </View>
  );
}

/** Text with the usual answers one tap away (the web's datalist). */
export function Suggested({ value, onChange, options, placeholder, label }: { value: string; onChange: (value: string) => void; options: string[]; placeholder: string; label: string }) {
  const left = options.filter((o) => o !== value).slice(0, 9);
  return (
    <Stack gap={8}>
      <Input value={value} onChangeText={onChange} maxLength={40} placeholder={placeholder} accessibilityLabel={label} />
      {left.length > 0 ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {left.map((o) => (
            <Press key={o} onPress={() => onChange(o)} style={{ minHeight: 34, justifyContent: "center", borderRadius: radius.full, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, paddingHorizontal: 12 }}>
              <Txt size={13}>{o}</Txt>
            </Press>
          ))}
        </View>
      ) : null}
    </Stack>
  );
}

export function EditPlanningForm({ planning, goals, lists }: { planning: Planning; goals: Named[]; lists: Named[] }) {
  const { run, pending, state } = useAction("updatePlanning");
  const trip = planning.kind === "trip";
  const [f, set] = useFields({
    name: planning.name,
    place: planning.place ?? "",
    note: planning.note ?? "",
    startsOn: planning.starts_on,
    endsOn: planning.ends_on,
    startTime: timeLabel(planning.start_time) ?? "",
    budget: reais(planning.budget_cents),
    goalId: planning.goal_id ?? "",
    shoppingListId: planning.shopping_list_id ?? "",
  });
  const named = (list: Named[], empty: string) => [{ value: "", label: empty }, ...list.map((x) => ({ value: x.id, label: x.name }))];
  return (
    <Stack gap={20}>
      <Field label="Nome"><Input value={f.name} onChangeText={set("name")} maxLength={80} /></Field>
      <Field label="Destino ou endereço"><Input value={f.place} onChangeText={set("place")} maxLength={160} /></Field>
      <Field label="Detalhe" hint="Aparece no cartão, como “na casa nova” ou “padrinhos”."><Input value={f.note} onChangeText={set("note")} maxLength={80} /></Field>
      <Pair>
        <Field label={trip ? "Ida" : "Começa em"}><DateInput value={f.startsOn} onChange={set("startsOn")} /></Field>
        <Field label={trip ? "Volta" : "Termina em"}><DateInput value={f.endsOn} onChange={set("endsOn")} /></Field>
      </Pair>
      <Pair>
        <Field label="Horário"><TimeInput value={f.startTime} onChange={set("startTime")} /></Field>
        <Field label="Orçamento"><Input value={f.budget} onChangeText={set("budget")} keyboardType="decimal-pad" placeholder="10.000,00" /></Field>
      </Pair>
      <Field label="Meta" hint={goals.length === 0 ? "Você ainda não tem metas neste espaço." : "Mostra quanto já foi guardado."}>
        <Select label="Meta" value={f.goalId} onChange={set("goalId")} options={named(goals, "Sem meta")} />
      </Field>
      <Field label="Lista de compras" hint={lists.length === 0 ? "Crie uma lista em Compras para ligar aqui." : "Uma lista de presentes ou do que falta comprar."}>
        <Select label="Lista de compras" value={f.shoppingListId} onChange={set("shoppingListId")} options={named(lists, "Sem lista")} />
      </Field>
      <FormMessage state={state} />
      <Button pending={pending} onPress={() => run({ id: planning.id, ...f })}>Salvar</Button>
    </Stack>
  );
}

export function DayForm({ planningId, day, title, note }: { planningId: string; day: string; title: string | null; note: string | null }) {
  const { run, pending, state } = useAction("saveDay");
  const [f, set] = useFields({ title: title ?? "", note: note ?? "" });
  return (
    <Stack>
      <Field label="Título do dia"><Input value={f.title} onChangeText={set("title")} maxLength={80} placeholder="Pelourinho e centro histórico" /></Field>
      <Field label="Observação"><Input value={f.note} onChangeText={set("note")} maxLength={80} placeholder="4,2 km a pé" /></Field>
      <FormMessage state={state} />
      <Button variant="secondary" pending={pending} onPress={() => run({ planning: planningId, day, ...f })}>Salvar dia</Button>
    </Stack>
  );
}

const STOP_KINDS = ["Voo", "Hospedagem", "Restaurante", "Passeio", "Passeio a pé", "Transporte", "Praia", "Compras", "Cerimônia"];

export function StopForm({ planningId, day, stop, days }: { planningId: string; day: string; stop?: Stop; days: { value: string; label: string }[] }) {
  const { run, pending, state } = useAction("saveStop");
  const [f, set] = useFields({
    title: stop?.title ?? "",
    day: stop?.day ?? day,
    atTime: timeLabel(stop?.at_time ?? null) ?? "",
    category: stop?.category ?? "",
    durationMin: stop?.duration_min ? String(stop.duration_min) : "",
    address: stop?.address ?? "",
    cost: reais(stop?.cost_cents),
    estimated: stop?.estimated ?? false,
    reservation: stop?.reservation ?? "",
    tip: stop?.tip ?? "",
    note: stop?.note ?? "",
  });
  return (
    <Stack gap={20}>
      <Field label="Nome"><Input value={f.title} onChangeText={set("title")} maxLength={100} placeholder="Almoço no Pelourinho" /></Field>
      <Pair>
        <Field label="Dia"><Select label="Dia" value={f.day} onChange={set("day")} options={days} /></Field>
        <Field label="Horário"><TimeInput value={f.atTime} onChange={set("atTime")} /></Field>
      </Pair>
      <Field label="Tipo"><Suggested label="Tipo" value={f.category} onChange={set("category")} options={STOP_KINDS} placeholder="Restaurante" /></Field>
      <Field label="Duração (min)"><Input value={f.durationMin} onChangeText={set("durationMin")} keyboardType="number-pad" placeholder="120" /></Field>
      <Field label="Endereço" hint="Sem endereço, a parada aparece como “A definir”."><Input value={f.address} onChangeText={set("address")} maxLength={200} /></Field>
      <Field label="Custo" hint="Entra no orçamento."><Input value={f.cost} onChangeText={set("cost")} keyboardType="decimal-pad" placeholder="180,00" /></Field>
      <ToggleRow title="Valor estimado" body="Aparece com ≈" on={f.estimated} onPress={() => set("estimated")(!f.estimated)} />
      <Field label="Reserva"><Input value={f.reservation} onChangeText={set("reservation")} maxLength={80} placeholder="Reserva para 2 às 12:30" /></Field>
      <Field label="Dica"><Input value={f.tip} onChangeText={set("tip")} maxLength={160} placeholder="Chegar cedo: a fila cresce depois das 10h" /></Field>
      <Field label="Nota"><Input value={f.note} onChangeText={set("note")} multiline maxLength={500} /></Field>
      <FormMessage state={state} />
      <Button pending={pending} onPress={() => run({ planning: planningId, id: stop?.id, ...f })}>{stop ? "Salvar" : "Adicionar parada"}</Button>
    </Stack>
  );
}

export function ItemForm({ planningId, item, category, categories, crew }: { planningId: string; item?: Item; category?: string; categories: string[]; crew: Crew }) {
  const { run, pending, state } = useAction("savePlanItem");
  const [f, set] = useFields({
    title: item?.title ?? "",
    category: item?.category ?? category ?? "",
    dueOn: item?.due_on ?? "",
    responsibleId: item?.responsible_id ?? "",
    amount: reais(item?.amount_cents),
    estimated: item?.estimated ?? false,
    unitLabel: item?.unit_label ?? "",
    unit: reais(item?.unit_cents),
    unitCount: item?.unit_count ? String(item.unit_count) : "",
    address: item?.address ?? "",
    addressNote: item?.address_note ?? "",
    note: item?.note ?? "",
  });
  return (
    <Stack gap={20}>
      <Field label="Nome"><Input value={f.title} onChangeText={set("title")} maxLength={100} placeholder="Hotel" /></Field>
      <Field label="Grupo"><Suggested label="Grupo" value={f.category} onChange={set("category")} options={categories} placeholder="Reservas" /></Field>
      <Field label="Fazer até"><OptionalDate label="Fazer até" value={f.dueOn} onChange={set("dueOn")} /></Field>
      {crew.length > 1 ? <Field label="Quem cuida"><Select label="Quem cuida" value={f.responsibleId} onChange={set("responsibleId")} options={[{ value: "", label: "Os dois" }, ...crewOptions(crew)]} /></Field> : null}
      <Field label="Valor total" hint="Deixe vazio se não tem custo."><Input value={f.amount} onChangeText={set("amount")} keyboardType="decimal-pad" placeholder="3.360,00" /></Field>
      <ToggleRow title="Valor estimado" body="Aparece com ≈" on={f.estimated} onPress={() => set("estimated")(!f.estimated)} />
      <Field label="Conta do valor" hint="Opcional: “Diária R$ 560 × 6”.">
        <Row gap={8}>
          <View style={{ flex: 1.2 }}><Input value={f.unitLabel} onChangeText={set("unitLabel")} accessibilityLabel="O que se repete" maxLength={40} placeholder="Diária" /></View>
          <View style={{ flex: 1 }}><Input value={f.unit} onChangeText={set("unit")} accessibilityLabel="Valor de cada" keyboardType="decimal-pad" placeholder="560,00" /></View>
          <View style={{ flex: 0.7 }}><Input value={f.unitCount} onChangeText={set("unitCount")} accessibilityLabel="Quantidade" keyboardType="number-pad" placeholder="6" /></View>
        </Row>
      </Field>
      <Field label="Endereço"><Input value={f.address} onChangeText={set("address")} maxLength={200} /></Field>
      <Field label="Sobre o endereço"><Input value={f.addressNote} onChangeText={set("addressNote")} maxLength={160} placeholder="Check-in 14:00 · check-out 12:00" /></Field>
      <Field label="Notas"><Input value={f.note} onChangeText={set("note")} multiline maxLength={1000} /></Field>
      <FormMessage state={state} />
      <Button pending={pending} onPress={() => run({ planning: planningId, id: item?.id, ...f })}>{item ? "Salvar" : "Adicionar item"}</Button>
    </Stack>
  );
}

export function PaymentForm({ itemId, amountCents, today }: { itemId: string; amountCents: number | null; today: string }) {
  const { run, pending, state } = useAction("addPayment");
  const [f, set] = useFields({ label: "", amount: reais(amountCents), count: "1", dueOn: today, paid: false });
  return (
    <Stack>
      <Field label="Nome"><Input value={f.label} onChangeText={set("label")} maxLength={60} placeholder="Sinal, restante no check-in…" /></Field>
      <Pair>
        <Field label="Valor total"><Input value={f.amount} onChangeText={set("amount")} keyboardType="decimal-pad" placeholder="1.008,00" /></Field>
        <Field label="Parcelas"><Input value={f.count} onChangeText={set("count")} keyboardType="number-pad" /></Field>
      </Pair>
      <Field label="Vence em" hint="Com mais de uma parcela, uma por mês a partir desta data."><OptionalDate label="Vence em" value={f.dueOn} onChange={set("dueOn")} /></Field>
      <ToggleRow title="Já paguei" body="Marca como pago por você." on={f.paid} onPress={() => set("paid")(!f.paid)} />
      <FormMessage state={state} />
      <Button variant="secondary" pending={pending} onPress={() => run({ item: itemId, ...f })}>Adicionar pagamento</Button>
    </Stack>
  );
}

export function PayForm({ paymentId, today, me, crew }: { paymentId: string; today: string; me: string; crew: Crew }) {
  const { run, pending, state } = useAction("payPayment");
  const [f, set] = useFields({ paidBy: me, paidOn: today });
  return (
    <Stack>
      {crew.length > 1 ? <Field label="Quem pagou"><Segmented label="Quem pagou" value={f.paidBy} onChange={set("paidBy")} options={crewOptions(crew)} /></Field> : null}
      <Field label="Pago em"><DateInput value={f.paidOn} onChange={set("paidOn")} label="Pago em" /></Field>
      <FormMessage state={state} />
      <Button pending={pending} onPress={() => run({ id: paymentId, ...f })}>Marcar como paga</Button>
    </Stack>
  );
}

export function LinkDebitForm({ planningId, itemId, paymentId, debits }: { planningId: string; itemId: string; paymentId: string; debits: Debit[] }) {
  const { run, pending, state } = useAction("linkPayment");
  const [chosen, setChosen] = useState(debits[0]?.id ?? "");
  return (
    <Stack>
      <Txt size={14} weight="medium">Qual débito pagou?</Txt>
      {debits.map((d) => <RadioCard key={d.id} selected={chosen === d.id} onPress={() => setChosen(d.id)} title={d.merchant} body={formatDayShort(d.date)} right={`− ${formatBRL(d.cents)}`} />)}
      <FormMessage state={state} />
      <Button pending={pending} pendingText="Ligando…" onPress={() => run({ planning: planningId, item: itemId, payment: paymentId, transaction: chosen })}>Ligar ao pagamento</Button>
    </Stack>
  );
}

export function QuoteForm({ itemId }: { itemId: string }) {
  const { run, pending, state } = useAction("addQuote");
  const [f, set, setAll] = useFields({ supplier: "", amount: "" });
  return (
    <Stack>
      <Pair>
        <Field label="Fornecedor"><Input value={f.supplier} onChangeText={set("supplier")} maxLength={60} placeholder="Sabor da Vila" /></Field>
        <Field label="Valor"><Input value={f.amount} onChangeText={set("amount")} keyboardType="decimal-pad" placeholder="980,00" /></Field>
      </Pair>
      <FormMessage state={state} />
      <Button variant="secondary" pending={pending} onPress={() => run({ item: itemId, ...f }).then((r) => { if (r?.ok) setAll({ supplier: "", amount: "" }); })}>Adicionar orçamento</Button>
    </Stack>
  );
}

export function GuestForm({ planningId }: { planningId: string }) {
  const { run, pending, state } = useAction("addGuest");
  const [f, set, setAll] = useFields({ name: "", people: "1" });
  return (
    <Stack>
      <Row align="flex-start">
        <Field label="Convidado" style={{ flex: 1 }}><Input value={f.name} onChangeText={set("name")} maxLength={80} placeholder="Tia Lúcia e família" /></Field>
        <Field label="Pessoas" style={{ width: 96 }}><Input value={f.people} onChangeText={set("people")} keyboardType="number-pad" /></Field>
      </Row>
      <FormMessage state={state} />
      <Button variant="secondary" pending={pending} onPress={() => run({ planning: planningId, ...f }).then((r) => { if (r?.ok) setAll({ name: "", people: "1" }); })}>Adicionar convidado</Button>
    </Stack>
  );
}

/** Second step of a deletion: the first tap only opens the question. `to`: where to go once it is gone. */
export function ConfirmDelete({ action, fields, label, question, to }: { action: string; fields: Record<string, string>; label: string; question: string; to: string }) {
  const [asking, setAsking] = useState(false);
  const { run, pending, state } = useAction(action, { onRedirect: () => router.dismissTo(to as never) });
  if (!asking) return <Press onPress={() => setAsking(true)} style={{ minHeight: 44, justifyContent: "center" }}><Txt size={14} weight="medium" color={colors.danger}>{label}</Txt></Press>;
  return (
    <Stack gap={8} style={{ borderRadius: radius.lg, backgroundColor: colors.dangerBg, padding: 16 }}>
      <Txt size={14} color={colors.danger}>{question}</Txt>
      <FormMessage state={state} />
      <Row gap={8}>
        <Button variant="danger" size="sm" full={false} pending={pending} pendingText="Apagando…" onPress={() => run(fields)}>Apagar</Button>
        <Button variant="ghost" size="sm" full={false} onPress={() => setAsking(false)}>Cancelar</Button>
      </Row>
    </Stack>
  );
}
