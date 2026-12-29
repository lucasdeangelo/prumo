import { formatBRL } from "@domain/money";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";

import { useAction, useTaps } from "@/lib/query";
import { Avatar } from "@/ui/finance";
import { CheckIcon, XIcon } from "@/ui/icons";
import { Button, Card, Chip, Flex, FormMessage, HideValuesButton, Input, Label, ListGroup, Muted, PageHeader, Press, Row, SectionHeader, Txt } from "@/ui/kit";
import { DashedNote, openUrl, Progress } from "@/ui/purchases";
import { Screen } from "@/ui/screen";
import { colors, type Person } from "@/ui/theme";

type Item = { id: string; name: string; quantity: string | null; section: string | null; status: "todo" | "cart" | "bought" | "gift"; cents: number | null; url: string | null; buyer: Person | null; detail: string };
type Data = {
  id: string;
  name: string;
  kind: "market" | "diverse";
  open: boolean;
  ours: boolean;
  who: string;
  hiddenFrom: string | null;
  note: string | null;
  plan: { id: string; name: string; budgetCents: number | null } | null;
  budgetCents: number | null;
  paidCents: number | null;
  doneOn: string | null;
  totals: { count: number; estimateCents: number; doneCount: number; doneCents: number; gifts: number; leftCount: number; leftCents: number };
  boughtCount: number;
  spentCents: number;
  sections: string[];
  items: Item[];
};

const FILTERS = [
  { key: "todos", label: "Todos", match: () => true },
  { key: "faltam", label: "Faltam", match: (i: Item) => i.status === "todo" },
  { key: "comprados", label: "Comprados", match: (i: Item) => i.status === "bought" || i.status === "cart" },
  { key: "presentes", label: "Presentes", match: (i: Item) => i.status === "gift" },
] as const;

function bySection(items: Item[]) {
  const groups = new Map<string, Item[]>();
  for (const item of items) groups.set(item.section ?? "", [...(groups.get(item.section ?? "") ?? []), item]);
  return [...groups].sort(([a], [b]) => (a === "" ? 1 : b === "" ? -1 : 0));
}

export default function ShoppingList() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Screen<Data> path={`purchases/lists/${id}`} keyboard fallbackBack="/purchases/lists">
      {(d) => (d.kind === "market" ? <MarketView d={d} /> : <DiverseView d={d} />)}
    </Screen>
  );
}

function MarketView({ d }: { d: Data }) {
  const status = useTaps("itemStatus");
  const remove = useTaps("removeItem");
  const repeat = useAction("repeatList");
  const t = d.totals;
  const over = d.plan?.budgetCents ? t.estimateCents - d.plan.budgetCents : null;
  return (
    <>
      <PageHeader title={d.name} subtitle={`${d.ours ? "Nosso" : "Meu"} · ${d.who}`} back="/purchases/lists" action={<HideValuesButton />} />
      {d.plan ? (
        <Press href={`/purchases/${d.plan.id}`} style={{ marginTop: -12 }}>
          <Txt size={14} color={colors.mutedForeground}>Plano <Txt size={14} color={colors.primary} weight="medium">{d.plan.name}</Txt>{d.plan.budgetCents ? ` · orçamento ${formatBRL(d.plan.budgetCents)}` : ""}</Txt>
        </Press>
      ) : null}

      <Card style={{ gap: 4, padding: 16 }}>
        <Label>{d.open ? "Estimado" : "Pago"}</Label>
        <Txt size={32} weight="medium" tabular tracking={-0.6} lh={38}>{formatBRL(d.open ? t.estimateCents : d.paidCents ?? t.estimateCents)}</Txt>
        {d.open && over ? <Txt size={14} color={colors.mutedForeground}>{formatBRL(Math.abs(over))} {over > 0 ? "acima" : "abaixo"} do plano</Txt> : null}
        {!d.open && d.paidCents ? <Txt size={14} color={colors.mutedForeground}>Estimado {formatBRL(t.estimateCents)} · ligada ao débito{d.doneOn ? ` em ${d.doneOn}` : ""}</Txt> : null}
        {d.open ? (
          <Row style={{ justifyContent: "space-between", marginTop: 8, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12 }}>
            <Txt size={14}>No carrinho: {t.doneCount} de {t.count}</Txt>
            <Txt size={14} tabular color={colors.mutedForeground}>≈ {formatBRL(t.doneCents)}</Txt>
          </Row>
        ) : null}
      </Card>

      {d.open ? <AddItem listId={d.id} kind="market" /> : null}
      {d.open ? (
        <View style={{ gap: 8 }}>
          <Button variant="outline" pending={repeat.pending} pendingText="Repetindo…" onPress={() => repeat.run({ listId: d.id })}>Repetir os itens da última lista</Button>
          <FormMessage state={repeat.state} />
        </View>
      ) : null}

      {bySection(d.items).map(([section, group]) => (
        <View key={section || "-"} style={{ gap: 8 }}>
          <SectionHeader title={<Txt size={16} weight="semibold">{section || "Outros"} <Txt size={16} color={colors.mutedForeground}>· {group.filter((i) => i.status !== "todo").length} de {group.length}</Txt></Txt>} />
          <ListGroup>
            {group.filter((item) => !remove.tapped(item.id)).map((item) => {
              const inCart = (status.tapped(item.id) ?? item.status) !== "todo";
              return (
                <Row key={item.id} gap={8} style={{ paddingHorizontal: 8, paddingVertical: 4, minHeight: 52 }}>
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: inCart, disabled: !d.open }}
                    accessibilityLabel={inCart ? `Tirar ${item.name} do carrinho` : `Pôr ${item.name} no carrinho`}
                    disabled={!d.open}
                    onPress={() => status.tap(item.id, inCart ? "todo" : "cart", { id: item.id, status: inCart ? "todo" : "cart" })}
                    style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
                  >
                    <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: inCart ? colors.primary : colors.border, backgroundColor: inCart ? colors.primary : colors.card, alignItems: "center", justifyContent: "center" }}>
                      {inCart ? <CheckIcon size={14} color="#ffffff" strokeWidth={2.4} /> : null}
                    </View>
                  </Pressable>
                  <Flex style={{ gap: 2 }}>
                    <Txt size={15} numberOfLines={1} color={inCart ? colors.mutedForeground : colors.foreground} style={inCart ? { textDecorationLine: "line-through" } : undefined}>{item.name}</Txt>
                    {item.quantity ? <Txt size={13} color={colors.mutedForeground}>{item.quantity}</Txt> : null}
                  </Flex>
                  {item.buyer ? <Avatar person={item.buyer} size={22} /> : null}
                  {item.cents ? <Txt size={14} tabular color={colors.mutedForeground}>{formatBRL(item.cents)}</Txt> : null}
                  {d.open ? (
                    <Pressable accessibilityRole="button" accessibilityLabel={`Remover ${item.name}`} onPress={() => remove.tap(item.id, "gone", { id: item.id })} style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center" }}>
                      <XIcon size={16} color={colors.mutedForeground} />
                    </Pressable>
                  ) : null}
                </Row>
              );
            })}
          </ListGroup>
        </View>
      ))}
      {d.items.length === 0 ? <DashedNote>Lista vazia. Adicione itens acima, vários de uma vez separados por vírgula.</DashedNote> : null}

      {d.open && d.items.length ? (
        <View style={{ gap: 6 }}>
          <Button href={`/purchases/lists/${d.id}/debit`}>Terminei as compras</Button>
          <Muted size={13} center>Quando o débito cair no banco, a gente liga ele a esta lista.</Muted>
        </View>
      ) : null}
    </>
  );
}

function DiverseView({ d }: { d: Data }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("todos");
  const match = FILTERS.find((x) => x.key === filter)!.match;
  const remove = useTaps("removeItem");
  const shown = d.items.filter(match).filter((i) => !remove.tapped(i.id));
  const t = d.totals;
  return (
    <>
      <PageHeader title={d.name} subtitle={`Lista diversa · ${d.ours ? "Nosso" : "Meu"}${d.hiddenFrom ? ` · escondida de ${d.hiddenFrom}` : ""}`} back="/purchases/lists" action={<HideValuesButton />} />
      {d.note ? <Muted style={{ marginTop: -12 }}>{d.note} · {d.items.length} itens</Muted> : null}

      <Card style={{ gap: 12, padding: 16 }}>
        <Row style={{ justifyContent: "space-between" }} align="flex-end">
          <View style={{ gap: 2 }}>
            <Label>Gasto até agora</Label>
            <Txt size={28} weight="medium" tabular tracking={-0.5} lh={34}>{formatBRL(d.spentCents)}</Txt>
          </View>
          {d.budgetCents ? (
            <View style={{ gap: 2, alignItems: "flex-end" }}>
              <Label>Orçamento</Label>
              <Txt size={15} weight="medium" tabular>{formatBRL(d.budgetCents)}</Txt>
            </View>
          ) : null}
        </Row>
        {d.budgetCents ? <Progress value={d.spentCents} total={d.budgetCents} /> : null}
        <Row style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12 }} align="flex-start">
          <Flex><Txt size={13} color={colors.mutedForeground}>Comprados</Txt><Txt size={15} weight="medium">{d.boughtCount}</Txt></Flex>
          <Flex><Txt size={13} color={colors.mutedForeground}>Presentes</Txt><Txt size={15} weight="medium">{t.gifts}</Txt></Flex>
          <Flex><Txt size={13} color={colors.mutedForeground}>Faltam {t.leftCount}</Txt><Txt size={15} weight="medium" tabular>≈ {formatBRL(t.leftCents)}</Txt></Flex>
        </Row>
      </Card>

      <AddItem listId={d.id} kind="diverse" />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ marginHorizontal: -20 }}>
        <View style={{ width: 12 }} />
        {FILTERS.map((x) => <Chip key={x.key} label={`${x.label} · ${d.items.filter(x.match).length}`} active={filter === x.key} onPress={() => setFilter(x.key)} />)}
        <View style={{ width: 12 }} />
      </ScrollView>

      {bySection(shown).map(([section, group]) => {
        const all = d.items.filter((i) => (i.section ?? "") === section);
        return (
          <View key={section || "-"} style={{ gap: 8 }}>
            <SectionHeader title={<Txt size={16} weight="semibold">{section || "Outros"} <Txt size={16} color={colors.mutedForeground}>· {all.filter((i) => i.status !== "todo").length} de {all.length}</Txt></Txt>} />
            <ListGroup>{group.map((item) => <DiverseRow key={item.id} listId={d.id} item={item} onRemove={() => remove.tap(item.id, "gone", { id: item.id })} />)}</ListGroup>
          </View>
        );
      })}
      {shown.length === 0 ? <DashedNote>Nada aqui ainda.</DashedNote> : null}
    </>
  );
}

function DiverseRow({ listId, item: saved, onRemove }: { listId: string; item: Item; onRemove: () => void }) {
  const [open, setOpen] = useState(false);
  const [price, setPrice] = useState("");
  const [note, setNote] = useState("");
  const taps = useTaps("itemStatus");
  const tapped = taps.tapped("status") as Item["status"] | undefined;
  const item: Item = tapped ? { ...saved, status: tapped, detail: "", buyer: null } : saved;
  const set = (status: Item["status"], extra = {}) => taps.tap("status", status, { id: item.id, status, ...extra });
  const label = item.status === "bought" ? "Comprado" : item.status === "gift" ? "Presente" : "Falta";
  return (
    <View>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen((v) => !v)} style={({ pressed }) => [{ minHeight: 56, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12 }, pressed && { backgroundColor: colors.rowPress }]}>
        <Flex style={{ gap: 2 }}>
          <Txt size={15} weight="medium" numberOfLines={1}>{item.name}</Txt>
          <Txt size={13} color={colors.mutedForeground} numberOfLines={1}>{item.detail || (item.url ? "1 link" : " ")}</Txt>
        </Flex>
        <View style={{ alignItems: "flex-end", gap: 4 }}>
          <View style={{ borderRadius: 4, paddingHorizontal: 6, paddingVertical: 1, backgroundColor: item.status === "todo" ? colors.muted : colors.secondary }}>
            <Txt size={11} weight="medium" lh={16} color={item.status === "todo" ? colors.mutedForeground : colors.secondaryForeground}>{label}</Txt>
          </View>
          <Txt size={14} tabular>{item.status === "gift" ? "—" : item.cents ? formatBRL(item.cents) : ""}</Txt>
        </View>
        {item.buyer && item.status === "bought" ? <Avatar person={item.buyer} size={22} /> : null}
      </Pressable>
      {open ? (
        <View style={{ gap: 8, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.rowPress, paddingHorizontal: 16, paddingVertical: 12 }}>
          {item.url ? <Press onPress={() => openUrl(item.url!)} style={{ minHeight: 36, justifyContent: "center" }}><Txt size={14} weight="medium" color={colors.primary}>Abrir link ↗</Txt></Press> : null}
          <Button variant="secondary" href={`/purchases/lists/${listId}/items/${item.id}`}>Editar item</Button>
          {item.status === "todo" ? (
            <>
              <Row gap={8}>
                <View style={{ flex: 1 }}><Input value={price} onChangeText={setPrice} keyboardType="decimal-pad" placeholder="Quanto pagou (opcional)" accessibilityLabel="Quanto pagou" /></View>
                <Button full={false} onPress={() => set("bought", { price })}>Comprei</Button>
              </Row>
              <Row gap={8}>
                <View style={{ flex: 1 }}><Input value={note} onChangeText={setNote} maxLength={80} placeholder="De quem? (opcional)" accessibilityLabel="De quem foi o presente" /></View>
                <Button full={false} variant="outline" onPress={() => set("gift", { note })}>Ganhamos</Button>
              </Row>
            </>
          ) : (
            <Button variant="outline" onPress={() => set("todo")}>Voltar para “falta”</Button>
          )}
          <Button variant="ghost" color={colors.danger} onPress={onRemove}>Remover item</Button>
        </View>
      ) : null}
    </View>
  );
}

function AddItem({ listId, kind }: { listId: string; kind: "market" | "diverse" }) {
  const { run, pending, state } = useAction("addItem");
  const [more, setMore] = useState(false);
  const [f, setF] = useState({ name: "", quantity: "", section: "", estimate: "" });
  const set = (key: keyof typeof f) => (value: string) => setF((x) => ({ ...x, [key]: value }));
  const submit = async () => {
    const result = await run({ listId, ...f });
    if (result?.ok) setF((x) => ({ ...x, name: "", quantity: "", estimate: "" }));
  };
  return (
    <View style={{ gap: 8 }}>
      <Row gap={8}>
        <View style={{ flex: 1 }}>
          <Input value={f.name} onChangeText={set("name")} maxLength={400} placeholder={kind === "market" ? "Itens, separados por vírgula" : "Adicionar item ou colar link"} accessibilityLabel="Novo item" returnKeyType="done" onSubmitEditing={() => f.name.trim() && submit()} autoCapitalize="sentences" />
        </View>
        <Button full={false} pending={pending} pendingText="…" disabled={!f.name.trim()} onPress={submit}>Adicionar</Button>
      </Row>
      {more ? (
        <Row gap={8}>
          <View style={{ flex: 1 }}><Input value={f.quantity} onChangeText={set("quantity")} maxLength={40} placeholder="Qtd." accessibilityLabel="Quantidade" /></View>
          <View style={{ flex: 1 }}><Input value={f.section} onChangeText={set("section")} maxLength={40} placeholder="Seção" accessibilityLabel="Seção" /></View>
          <View style={{ flex: 1 }}><Input value={f.estimate} onChangeText={set("estimate")} keyboardType="decimal-pad" placeholder="≈ R$" accessibilityLabel="Preço estimado" /></View>
        </Row>
      ) : (
        <Press onPress={() => setMore(true)} style={{ minHeight: 32, justifyContent: "center", alignSelf: "flex-start" }}>
          <Txt size={14} weight="medium" color={colors.primary}>+ quantidade, seção e preço</Txt>
        </Press>
      )}
      <FormMessage state={state} />
    </View>
  );
}

