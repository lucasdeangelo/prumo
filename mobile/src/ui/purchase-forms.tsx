// Compras forms (components/app/purchase-forms.tsx on the web), posting to the same server actions.
import { centsToInput, formatBRL, parseBRL } from "@domain/money";
import { PLAN_KIND_HINT, PLAN_KIND_ONE, PLAN_KINDS, readyMonth, WEEKDAY_LABEL, type PlanKind } from "@domain/purchases";
import { useState } from "react";
import { View } from "react-native";

import { useAction } from "@/lib/query";

import { Pair } from "./forms";
import { Button, Field, FormMessage, Input, RadioCard, Segmented, Select, Stack, Txt } from "./kit";
import { colors, radius } from "./theme";

export function SpaceChoice({ value, onChange, partnerName }: { value: "meu" | "nosso"; onChange: (v: "meu" | "nosso") => void; partnerName: string }) {
  return (
    <View style={{ gap: 8 }}>
      <Txt size={14} weight="medium">De quem é</Txt>
      <Segmented label="De quem é" value={value} onChange={onChange} options={[{ value: "meu", label: "Meu" }, { value: "nosso", label: "Nosso" }]} />
      <Txt size={13} color={colors.mutedForeground}>No Nosso, você e {partnerName} veem e editam.</Txt>
    </View>
  );
}

export type PlanDefaults = {
  id?: string;
  kind?: PlanKind | null;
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

const money = (cents: number | null | undefined) => (cents ? centsToInput(cents) : "");

/** Novo plano / Editar plano. The kind decides which fields matter. */
export function PlanForm({ partnerName, defaultSpace, today, defaults = {}, savedCents = 0 }: { partnerName?: string | null; defaultSpace: "meu" | "nosso"; today: string; defaults?: PlanDefaults; savedCents?: number }) {
  const editing = Boolean(defaults.id);
  const { run, pending, state } = useAction(editing ? "updatePlan" : "createPlan");
  const [kind, setKind] = useState<PlanKind>(defaults.kind ?? "big");
  const [mode, setMode] = useState<"product" | "type">(defaults.mode ?? "product");
  const [space, setSpace] = useState<"meu" | "nosso">(defaultSpace);
  const [f, setF] = useState({
    name: defaults.name ?? defaults.link?.title ?? "",
    category: defaults.category ?? "",
    budget: money(defaults.budgetCents ?? defaults.link?.priceCents),
    monthlySaving: money(defaults.monthlySavingCents),
    dayOfMonth: String(defaults.dayOfMonth ?? 5),
    weekday: String(defaults.weekday ?? 6),
    requirements: (defaults.requirements ?? []).join(", "),
    link: "",
    alertBelow: money(defaults.alertBelowCents),
  });
  const set = (key: keyof typeof f) => (value: string) => setF((x) => ({ ...x, [key]: value }));
  const shopping = kind === "big" || kind === "unforeseen";
  const budgetCents = parseBRL(f.budget);
  const savingCents = parseBRL(f.monthlySaving);
  const ready = kind === "big" && budgetCents && savingCents ? readyMonth(budgetCents - savedCents, savingCents, today) : null;

  const submit = () =>
    run({
      ...(editing ? { id: defaults.id } : {}),
      space,
      kind,
      mode: shopping ? mode : "product",
      name: f.name,
      category: f.category,
      budget: f.budget,
      monthlySaving: kind === "big" ? f.monthlySaving : "",
      dayOfMonth: kind === "fixed" ? f.dayOfMonth : "",
      weekday: kind === "weekly" ? f.weekday : "",
      requirements: shopping && mode === "type" ? f.requirements : "",
      ...(editing ? { alertBelow: kind === "big" ? f.alertBelow : "" } : {}),
      ...(!editing && defaults.link
        ? { link: defaults.link.url, linkTitle: defaults.link.title, linkPrice: money(defaults.link.priceCents), linkStore: defaults.link.store, linkImage: defaults.link.image ?? "" }
        : !editing && f.link.trim()
          ? { link: f.link.trim() }
          : {}),
    });

  return (
    <Stack gap={20}>
      {!editing ? (
        <View style={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel="Que tipo de compra?">
          <Txt size={14} weight="medium">Que tipo de compra?</Txt>
          {PLAN_KINDS.map((value) => <RadioCard key={value} selected={kind === value} onPress={() => setKind(value)} title={PLAN_KIND_ONE[value]} body={PLAN_KIND_HINT[value]} />)}
        </View>
      ) : null}

      <Field label="Nome">
        <Input value={f.name} onChangeText={set("name")} maxLength={80} placeholder={kind === "fixed" ? "Compra do mês no atacado" : kind === "weekly" ? "Feira de sábado" : kind === "unforeseen" ? "Chuveiro elétrico" : "Geladeira"} />
      </Field>

      {shopping ? (
        <View style={{ gap: 8 }}>
          <Txt size={14} weight="medium">É um produto certo ou um tipo de produto?</Txt>
          <Segmented label="Produto ou tipo" value={mode} onChange={setMode} options={[{ value: "product", label: "Produto certo" }, { value: "type", label: "Tipo de produto" }]} />
          <Txt size={13} color={colors.mutedForeground}>Tipo de produto guarda links de modelos diferentes para comparar. Produto certo junta lojas do mesmo modelo.</Txt>
        </View>
      ) : null}

      {shopping && mode === "type" ? (
        <Field label="O que precisa ter" hint="Separe por vírgula, ex.: 5 bocas, acendimento automático, inox">
          <Input value={f.requirements} onChangeText={set("requirements")} maxLength={400} />
        </Field>
      ) : null}

      {!editing ? (
        defaults.link ? (
          <View style={{ gap: 2, borderRadius: radius.md, backgroundColor: colors.muted, paddingHorizontal: 16, paddingVertical: 12 }}>
            <Txt size={14} weight="medium">Primeiro link: {defaults.link.store}</Txt>
            <Txt size={14} color={colors.mutedForeground} numberOfLines={1}>{defaults.link.title}{defaults.link.priceCents ? ` · ${formatBRL(defaults.link.priceCents)}` : ""}</Txt>
          </View>
        ) : shopping || kind === "fixed" ? (
          <Field label={mode === "type" && shopping ? "Colar link do primeiro modelo (opcional)" : "Colar link do produto (opcional)"} hint="Lemos a página e trazemos nome, foto e preço.">
            <Input value={f.link} onChangeText={set("link")} keyboardType="url" autoCapitalize="none" autoCorrect={false} placeholder="https://" />
          </Field>
        ) : null
      ) : null}

      <Field label={kind === "fixed" ? "Quanto querem gastar por mês" : kind === "weekly" ? "Quanto querem gastar por semana" : kind === "unforeseen" ? "Quanto deve custar (opcional)" : mode === "type" ? "Até quanto querem gastar (teto)" : "Quanto querem gastar"}>
        <Input value={f.budget} onChangeText={set("budget")} keyboardType="decimal-pad" placeholder="0,00" />
      </Field>

      {kind === "big" ? (
        <Field label="Guardar por mês" hint={ready ? `Com ${formatBRL(savingCents!)} por mês, o valor fica pronto em ${ready}.` : "Quanto separar por mês até a compra."}>
          <Input value={f.monthlySaving} onChangeText={set("monthlySaving")} keyboardType="decimal-pad" placeholder="0,00" />
        </Field>
      ) : null}

      {kind === "fixed" ? (
        <Field label="Dia do mês">
          <Input value={f.dayOfMonth} onChangeText={set("dayOfMonth")} keyboardType="number-pad" maxLength={2} />
        </Field>
      ) : null}

      {kind === "weekly" ? (
        <Field label="Dia da semana">
          <Select label="Dia da semana" value={f.weekday} onChange={set("weekday")} options={WEEKDAY_LABEL.map((label, i) => ({ value: String(i), label }))} />
        </Field>
      ) : null}

      <Field label="Categoria (opcional)" hint="Ex.: Mercado, Saúde, Pet, Casa">
        <Input value={f.category} onChangeText={set("category")} maxLength={40} />
      </Field>

      {editing && kind === "big" ? (
        <Field label="Avisar quando o preço ficar abaixo de (opcional)" hint="O Prumo confere os links uma vez por dia e avisa pelo WhatsApp.">
          <Input value={f.alertBelow} onChangeText={set("alertBelow")} keyboardType="decimal-pad" placeholder="0,00" />
        </Field>
      ) : null}

      {!editing && partnerName ? <SpaceChoice value={space} onChange={setSpace} partnerName={partnerName} /> : null}

      <FormMessage state={state} />
      <Button pending={pending} pendingText={editing ? "Salvando…" : "Criando…"} onPress={submit}>{editing ? "Salvar plano" : "Criar plano"}</Button>
    </Stack>
  );
}

/** "Guardei": money set aside for a big plan. */
export function SavingForm({ planId }: { planId: string }) {
  const { run, pending, state } = useAction("addSaving");
  const [amount, setAmount] = useState("");
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={{ flex: 1 }}><Input value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="Valor guardado" accessibilityLabel="Valor guardado" /></View>
        <Button full={false} variant="outline" pending={pending} pendingText="…" onPress={async () => { const r = await run({ planId, amount }); if (r?.ok) setAmount(""); }}>Guardei</Button>
      </View>
      <FormMessage state={state} />
    </View>
  );
}

/** The link fields (name, price, condition, details), for saving or editing a link. */
export function LinkFields({ f, set }: { f: { title: string; price: string; priceNote: string; details: string }; set: (key: "title" | "price" | "priceNote" | "details") => (v: string) => void }) {
  return (
    <>
      <Field label="Nome do produto"><Input value={f.title} onChangeText={set("title")} maxLength={160} /></Field>
      <Pair>
        <Field label="Preço"><Input value={f.price} onChangeText={set("price")} keyboardType="decimal-pad" placeholder="0,00" /></Field>
        <Field label="Condição (opcional)"><Input value={f.priceNote} onChangeText={set("priceNote")} maxLength={120} placeholder="12x · frete grátis" /></Field>
      </Pair>
      <Field label="Detalhes do modelo (opcional)"><Input value={f.details} onChangeText={set("details")} maxLength={160} placeholder="Forno 90 L · acendimento automático" /></Field>
    </>
  );
}
