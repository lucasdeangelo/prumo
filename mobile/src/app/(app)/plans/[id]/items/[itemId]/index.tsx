import { formatDayShort } from "@domain/dates";
import { formatBRL } from "@domain/money";
import { instalmentStatus, itemCost } from "@domain/planning";
import { router, useLocalSearchParams } from "expo-router";
import { View } from "react-native";

import { useAction, useTaps } from "@/lib/query";
import { ChevronLeftIcon, ChevronRightIcon, FileIcon } from "@/ui/icons";
import { Button, EmptyState, FormMessage, IconButton, ListGroup, PageHeader, Press, Row, SectionHeader, Txt } from "@/ui/kit";
import { AddressBox, cardBox, Cost, KindTag, Photo, Responsible, useDone, type Debit, type Item, type Opened, type PlanFile } from "@/ui/planning";
import { AddRow, FilesSection, LinksSection, RemoveButton } from "@/ui/planning-files";
import { PaymentForm, QuoteForm } from "@/ui/planning-forms";
import { Screen } from "@/ui/screen";
import { colors, radius } from "@/ui/theme";

type Suggestion = { paymentId: string; label: string; debit: Debit };
type Data = Opened & { suggestions: Suggestion[] };

export default function PlanningItemPage() {
  const { id, itemId } = useLocalSearchParams<{ id: string; itemId: string }>();
  return (
    <Screen<Data> path={`plans/${id}/items/${itemId}`} keyboard fallbackBack={`/plans/${id}`}>
      {(d) => {
        const item = d.planning.items.find((i) => i.id === itemId);
        return item ? <ItemView d={d} item={item} /> : <><PageHeader back={`/plans/${id}`} /><EmptyState title="Não encontrado">Esse item não existe mais.</EmptyState></>;
      }}
    </Screen>
  );
}

const Tag = ({ children, bg, fg }: { children: string; bg: string; fg: string }) => (
  <View style={{ borderRadius: radius.full, backgroundColor: bg, paddingHorizontal: 10, paddingVertical: 4 }}><Txt size={12} lh={16} weight="medium" color={fg}>{children}</Txt></View>
);
const PAID = { bg: "#e4f0e9", fg: "#1f5a3d" };

function ItemView({ d: { planning, crew, today, suggestions }, item }: { d: Data; item: Item }) {
  const { done, toggle } = useDone("item", item.id, Boolean(item.done_at));
  const files = planning.files.filter((f) => f.item_id === item.id);
  const status = instalmentStatus(item.payments);
  const next = item.payments.find((p) => !p.paid_on);
  const base = `/plans/${planning.id}`;
  const carer = crew.find((c) => c.userId === item.responsible_id)?.person;
  const cents = itemCost(item).cents;
  // What the instalments still do not cover, so the form opens with the right amount.
  const left = cents === null ? null : Math.max(0, cents - item.payments.reduce((sum, p) => sum + p.amount_cents, 0)) || null;
  return (
    <>
      <Row style={{ justifyContent: "space-between" }}>
        <View style={{ marginLeft: -12 }}><IconButton label="Voltar" onPress={() => (router.canGoBack() ? router.back() : router.replace(base as never))}><ChevronLeftIcon size={20} strokeWidth={1.8} /></IconButton></View>
        <KindTag center kind={planning.kind} text={`Checklist · ${item.category}`} icon={null} />
        <View style={{ width: 32 }} />
      </Row>
      <PhotoGrid photos={files.filter((f) => f.kind === "photo")} />
      <View style={{ gap: 8 }}>
        <Txt size={22} weight="medium" lh={28} tracking={-0.44}>{item.title}</Txt>
        <Row gap={8} style={{ flexWrap: "wrap" }}>
          {done ? <Tag {...PAID}>Feito</Tag> : null}
          {status ? <Tag {...(status.paid === status.total ? PAID : { bg: colors.warningBg, fg: colors.warningFg })}>{status.label}</Tag> : null}
          {!done && item.due_on ? <Txt size={12} color={colors.mutedForeground}>até {formatDayShort(item.due_on)}</Txt> : null}
          {crew.length > 1 ? <Row gap={6}><Responsible crew={crew} id={item.responsible_id} size={18} /><Txt size={12} color={colors.mutedForeground}>{carer ? `${carer.name} cuida` : "os dois cuidam"}</Txt></Row> : null}
        </Row>
      </View>

      <AmountCard base={base} item={item} />
      <AddRow label="Adicionar parcela ou pagamento"><PaymentForm key={item.payments.length} itemId={item.id} amountCents={left} today={today} /></AddRow>

      {item.address ? <View style={{ gap: 8 }}><SectionHeader title="Endereço" /><AddressBox address={item.address} note={item.address_note} /></View> : null}
      {item.payments.length === 0 || item.quotes.length > 0 ? <QuotesSection item={item} /> : null}
      <LinksSection links={planning.links.filter((l) => l.item_id === item.id)} itemId={item.id} />
      <FilesSection planningId={planning.id} files={files} itemId={item.id} />
      {item.note ? (
        <View style={[cardBox, { gap: 6, paddingHorizontal: 16, paddingVertical: 14 }]}>
          <Row gap={6}><FileIcon size={16} color={colors.mutedForeground} strokeWidth={1.8} /><Txt size={12} color={colors.mutedForeground}>Notas</Txt></Row>
          <Txt size={13}>{item.note}</Txt>
        </View>
      ) : null}
      <LinkedSection planningId={planning.id} item={item} suggestions={suggestions} />

      <Row gap={10}>
        <View style={{ flex: 1 }}><Button variant="outline" href={`${base}/items/${item.id}/edit`}>Editar</Button></View>
        <View style={{ flex: 1 }}>
          {next ? <Button href={`${base}/items/${item.id}/payments/${next.id}`} style={{ paddingHorizontal: 12 }}>Marcar parcela paga</Button> : <Button variant={done ? "secondary" : "default"} onPress={toggle}>{done ? "Reabrir item" : "Marcar como feito"}</Button>}
        </View>
      </Row>
    </>
  );
}

/** One big photo and two small ones; the last one says how many more there are. */
function PhotoGrid({ photos }: { photos: PlanFile[] }) {
  if (photos.length === 0) return null;
  const [first, second, third] = photos;
  const more = photos.length - 3;
  return (
    <Row gap={8} align="stretch" style={{ height: 150 }}>
      <Photo file={first} style={{ flex: 2, borderRadius: 14 }} />
      {second ? (
        <View style={{ flex: 1, gap: 8 }}>
          <Photo file={second} style={{ flex: 1, borderRadius: 12 }} />
          {third && more <= 0 ? <Photo file={third} style={{ flex: 1, borderRadius: 12 }} /> : null}
          {third && more > 0 ? <View style={{ flex: 1, borderRadius: 12, backgroundColor: colors.muted, alignItems: "center", justifyContent: "center" }}><Txt size={12}>+ {more + 1} fotos</Txt></View> : null}
        </View>
      ) : null}
    </Row>
  );
}

const line = { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingHorizontal: 18, paddingVertical: 8 } as const;

/** Total, unit price and the instalments, each one opening its own screen. */
function AmountCard({ base, item }: { base: string; item: Item }) {
  const cost = itemCost(item);
  return (
    <ListGroup>
      <View style={line}><Txt size={14} color={colors.mutedForeground}>Total</Txt><Cost cents={cost.cents} estimated={cost.estimated} /></View>
      {item.unit_cents ? <View style={line}><Txt size={14} color={colors.mutedForeground}>{item.unit_label ?? "Valor unitário"}</Txt><Txt size={14} tabular>{formatBRL(item.unit_cents)} × {item.unit_count ?? 1}</Txt></View> : null}
      {item.payments.map((p) => (
        <Press key={p.id} href={`${base}/items/${item.id}/payments/${p.id}`} style={line} pressedStyle={{ backgroundColor: colors.rowPress }}>
          <Txt size={14} color={colors.mutedForeground} style={{ flex: 1 }}>{p.label}{p.paid_on ? ` pago em ${formatDayShort(p.paid_on)}` : p.due_on ? ` · ${formatDayShort(p.due_on)}` : ""}</Txt>
          <Row gap={4}><Txt size={14} tabular weight={p.paid_on ? "medium" : "regular"} color={p.paid_on ? colors.success : colors.foreground}>{formatBRL(p.amount_cents)}</Txt><ChevronRightIcon size={16} color={colors.mutedForeground} /></Row>
        </Press>
      ))}
    </ListGroup>
  );
}

function QuotesSection({ item }: { item: Item }) {
  const choice = useTaps("chooseQuote");
  const removal = useTaps("deleteQuote");
  const chosen = choice.tapped("quote") ?? item.quotes.find((q) => q.chosen)?.id ?? "";
  const quotes = item.quotes.filter((q) => !removal.tapped(q.id));
  return (
    <View style={{ gap: 8 }}>
      <SectionHeader title="Orçamentos" />
      {quotes.length > 0 ? (
        <ListGroup>
          {quotes.map((q) => {
            const on = chosen === q.id;
            return (
              <Row key={q.id} gap={8} style={{ paddingLeft: 16, paddingRight: 4, paddingVertical: 6 }}>
                <View style={{ flex: 1 }}><Txt size={15} numberOfLines={1}>{q.supplier}</Txt><Txt size={13} tabular color={colors.mutedForeground}>{formatBRL(q.amount_cents)}</Txt></View>
                <Press onPress={() => choice.tap("quote", on ? "" : q.id, { item: item.id, quote: on ? "" : q.id })} style={{ minHeight: 44, justifyContent: "center", borderRadius: radius.full, borderWidth: 1, borderColor: on ? colors.foreground : colors.border, backgroundColor: on ? colors.foreground : colors.card, paddingHorizontal: 14 }}>
                  <Txt size={13} weight="medium" color={on ? colors.background : colors.foreground}>{on ? "Escolhido" : "Escolher"}</Txt>
                </Press>
                <RemoveButton label={`Apagar o orçamento de ${q.supplier}`} onPress={() => removal.tap(q.id, "gone", { id: q.id })} />
              </Row>
            );
          })}
        </ListGroup>
      ) : null}
      <AddRow label="Adicionar orçamento"><QuoteForm itemId={item.id} /></AddRow>
    </View>
  );
}

/** Debits already tied to an instalment, plus the ones that look like the next to tie. */
function LinkedSection({ planningId, item, suggestions }: { planningId: string; item: Item; suggestions: Suggestion[] }) {
  const unlink = useTaps("unlinkPayment");
  if (item.payments.length === 0) return null;
  const linked = item.payments.filter((p) => p.transaction_id && !unlink.tapped(p.id));
  const next = item.payments.find((p) => !p.paid_on);
  return (
    <View style={{ gap: 8 }}>
      <SectionHeader title="Ligado às movimentações" />
      {suggestions.map((s) => <SuggestedDebit key={s.paymentId} planningId={planningId} itemId={item.id} suggestion={s} />)}
      {linked.length > 0 ? (
        <ListGroup>
          {linked.map((p) => (
            <Row key={p.id} gap={8} style={{ paddingLeft: 16, paddingRight: 4, paddingVertical: 8 }}>
              <View style={{ flex: 1 }}>
                <Txt size={14} weight="medium" numberOfLines={1}>{p.merchant ?? p.label}</Txt>
                <Txt size={12} color={colors.mutedForeground} numberOfLines={1}>{[p.paid_on ? formatDayShort(p.paid_on) : null, p.account_label, p.label].filter(Boolean).join(" · ")}</Txt>
              </View>
              <Txt size={13} weight="medium" tabular>− {formatBRL(p.amount_cents)}</Txt>
              <RemoveButton label={`Desligar o débito de ${p.label}`} onPress={() => unlink.tap(p.id, "gone", { id: p.id })} />
            </Row>
          ))}
        </ListGroup>
      ) : null}
      {suggestions.length === 0 ? (
        <Txt size={12} color={colors.mutedForeground} style={{ paddingHorizontal: 4 }}>
          {next ? `Quando “${next.label}” cair no banco, o Prumo sugere ligar a este item.` : linked.length === 0 ? "Abra uma parcela para ligar o débito que a pagou." : "Todas as parcelas estão pagas."}
        </Txt>
      ) : null}
    </View>
  );
}

function SuggestedDebit({ planningId, itemId, suggestion: { paymentId, label, debit } }: { planningId: string; itemId: string; suggestion: Suggestion }) {
  const { run, pending, state } = useAction("linkPayment");
  return (
    <View style={{ gap: 12, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.primary, backgroundColor: "#f2f6f4", padding: 16 }}>
      <Txt size={14}>Este débito parece pagar “{label}”: <Txt size={14} weight="medium">{debit.merchant}</Txt>, {formatDayShort(debit.date)}, {formatBRL(debit.cents)}.</Txt>
      <FormMessage state={state} />
      <Button variant="secondary" pending={pending} pendingText="Ligando…" onPress={() => run({ planning: planningId, item: itemId, payment: paymentId, transaction: debit.id })}>Ligar ao item</Button>
    </View>
  );
}
