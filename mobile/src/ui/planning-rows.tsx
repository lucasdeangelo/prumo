// Rows of the checklist, inside an ArrangeArea: holding one lets it be dragged or deleted.
import { formatDayShort } from "@domain/dates";
import { formatBRL } from "@domain/money";
import { itemCost } from "@domain/planning";
import { ScrollView, View } from "react-native";

import { useTaps } from "@/lib/query";

import { ArrangeList, useRowTap } from "./arrange";
import { go, Press, Row, Txt } from "./kit";
import { CheckTarget, Cost, doneText, groupItems, openItem, Photo, Responsible, useDone, type Crew, type Item, type Planning } from "./planning";
import { colors, radius } from "./theme";

/** "2ª parcela 05/12", "até 06/12", "3 orçamentos", "2 links": what is worth knowing at a glance. */
function itemMeta(item: Item, done: boolean, counts: { links: number; attachments: number }): string {
  const next = item.payments.find((p) => !p.paid_on);
  const many = (n: number, one: string, more: string) => (n === 0 ? null : `${n} ${n === 1 ? one : more}`);
  return [
    item.address,
    next ? `${next.label}${next.due_on ? ` ${formatDayShort(next.due_on)}` : ""}` : null,
    !done && !next && item.due_on ? `até ${formatDayShort(item.due_on)}` : null,
    many(item.quotes.length, "orçamento", "orçamentos"),
    many(counts.links, "link", "links"),
    many(counts.attachments, "anexo", "anexos"),
    item.note?.split("\n")[0] ?? null,
  ].filter(Boolean).join(" · ");
}

function ItemContent({ planning, item, crew, arranging }: { planning: Planning; item: Item; crew: Crew; arranging: boolean }) {
  const { done, toggle } = useDone("item", item.id, Boolean(item.done_at));
  const quote = useTaps("chooseQuote");
  const tap = useRowTap();
  const files = planning.files.filter((f) => f.item_id === item.id);
  const photos = files.filter((f) => f.kind === "photo");
  const meta = itemMeta(item, done, { links: planning.links.filter((l) => l.item_id === item.id).length, attachments: files.length - photos.length });
  const cost = itemCost(item);
  const chosen = quote.tapped("quote") ?? item.quotes.find((q) => q.chosen)?.id ?? "";
  // Hidden, not removed: the finger that starts the drag may be on any of these.
  const away = arranging ? ({ display: "none" } as const) : undefined;
  return (
    <View style={{ paddingVertical: 8 }}>
      <Row gap={0} style={{ paddingLeft: 6, paddingRight: arranging ? 54 : 16 }}>
        <CheckTarget done={done} label={done ? `Desmarcar: ${item.title}` : `Marcar como feito: ${item.title}`} onPress={tap(toggle)} style={arranging ? { opacity: 0 } : undefined} />
        <Press onPress={tap(() => openItem(planning.id, item.id))} label={item.title} style={{ flex: 1, minHeight: 44, flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Txt size={15} weight="medium" lh={20} numberOfLines={arranging ? 1 : 3} color={done ? colors.disabledText : colors.foreground} style={done ? doneText : undefined}>{item.title}</Txt>
            {meta ? <Txt size={13} color={colors.mutedForeground} numberOfLines={arranging ? 1 : 2}>{meta}</Txt> : null}
          </View>
          <View collapsable={false} style={away}><Cost cents={cost.cents} estimated={cost.estimated} /></View>
        </Press>
        {crew.length > 1 ? <View collapsable={false} style={[{ marginLeft: 8 }, away]}><Responsible crew={crew} id={item.responsible_id} /></View> : null}
      </Row>
      {photos.length > 0 ? (
        <Row gap={6} style={[{ paddingLeft: 50, marginTop: 4 }, away]}>
          {photos.slice(0, 4).map((f) => <Photo key={f.id} file={f} style={{ width: 44, height: 44, borderRadius: 8 }} onPress={tap(() => openItem(planning.id, item.id))} />)}
        </Row>
      ) : null}
      {!done && item.quotes.length > 0 ? (
        <View style={[{ flexDirection: "row", flexWrap: "wrap", gap: 6, paddingLeft: 50, paddingRight: 16, marginTop: 4 }, away]}>
          {item.quotes.map((q) => {
            const on = chosen === q.id;
            return (
              <Press key={q.id} onPress={tap(() => quote.tap("quote", on ? "" : q.id, { item: item.id, quote: on ? "" : q.id }))} style={{ minHeight: 36, justifyContent: "center", borderRadius: radius.full, borderWidth: 1, borderColor: on ? colors.foreground : colors.border, backgroundColor: on ? colors.foreground : colors.card, paddingHorizontal: 12 }}>
                <Txt size={12} weight="medium" color={on ? colors.background : colors.foreground}>{formatBRL(q.amount_cents)} · {q.supplier}</Txt>
              </Press>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

/** `doneLast`: the screen shows what is done at the end, so an item only moves among its equals. */
export function ChecklistRows({ planning, items, crew, doneLast }: { planning: Planning; items: Item[]; crew: Crew; doneLast?: boolean }) {
  return (
    <ArrangeList
      rows={items.map((item) => ({
        id: item.id,
        title: item.title,
        zone: doneLast && item.done_at ? "done" : "",
        render: (arranging) => <ItemContent planning={planning} item={item} crew={crew} arranging={arranging} />,
      }))}
    />
  );
}

export const listBox = { borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, overflow: "hidden" } as const;

export function GroupedItems({ planning, items, crew, doneLast }: { planning: Planning; items: Item[]; crew: Crew; doneLast?: boolean }) {
  return (
    <View style={listBox}>
      {groupItems(items).map((g, i) => {
        const all = planning.items.filter((x) => x.category === g.category);
        return (
          <View key={g.category} style={i > 0 && { borderTopWidth: 1, borderTopColor: colors.border }}>
            <View style={{ backgroundColor: colors.rowPress, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 6 }}>
              <Txt size={12} weight="semibold" color={colors.mutedForeground}>{g.category} · {all.filter((x) => x.done_at).length} de {all.length}</Txt>
            </View>
            <ChecklistRows planning={planning} items={g.items} crew={crew} doneLast={doneLast} />
          </View>
        );
      })}
    </View>
  );
}

/** Horizontal strip that reaches the edges of the screen. */
export function ChipStrip({ children }: { children: React.ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }} style={{ marginHorizontal: -20 }}>
      {children}
    </ScrollView>
  );
}

export function PillChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Press onPress={onPress} style={{ minHeight: 44, justifyContent: "center", borderRadius: radius.full, borderWidth: 1, borderColor: active ? colors.foreground : colors.border, backgroundColor: active ? colors.foreground : colors.card, paddingHorizontal: 16 }}>
      <Txt size={13} weight="medium" color={active ? colors.background : colors.foreground}>{label}</Txt>
    </Press>
  );
}

/** "Tudo / Reservas · 4 / Mala · 11": narrows the checklist to one group. */
export function GroupChips({ planning, active, onPick }: { planning: Planning; active: string | null; onPick: (group: string | null) => void }) {
  const groups = groupItems(planning.items);
  if (groups.length < 2) return null;
  return (
    <ChipStrip>
      <PillChip label="Tudo" active={active === null} onPress={() => onPick(null)} />
      {groups.map((g) => <PillChip key={g.category} label={`${g.category} · ${g.items.length}`} active={active === g.category} onPress={() => onPick(g.category)} />)}
    </ChipStrip>
  );
}

export const newItem = (planningId: string, group: string | null) => go(`/plans/${planningId}/items/new${group ? `?grupo=${encodeURIComponent(group)}` : ""}`);
