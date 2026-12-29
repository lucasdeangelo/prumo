import { centsToInput } from "@domain/money";
import { useLocalSearchParams } from "expo-router";

import { useAction } from "@/lib/query";
import { Pair, useFields } from "@/ui/forms";
import { Button, DateInput, EmptyState, Field, FormMessage, Input, PageHeader, Segmented, Stack } from "@/ui/kit";
import { Suggested } from "@/ui/planning-forms";
import { Screen } from "@/ui/screen";

type Status = "todo" | "bought" | "gift";
type Item = {
  id: string;
  name: string;
  section: string | null;
  quantity: string | null;
  url: string | null;
  status: Status | "cart";
  estimateCents: number | null;
  priceCents: number | null;
  note: string | null;
  boughtBy: string | null;
  on: string | null;
};
/** The list itself, already here: the screen opens at once. */
type Data = { id: string; name: string; sections: string[]; items: Item[]; people: { value: string; label: string }[]; today: string };

export default function EditListItem() {
  const { id, itemId } = useLocalSearchParams<{ id: string; itemId: string }>();
  const back = `/purchases/lists/${id}`;
  return (
    <Screen<Data> path={`purchases/lists/${id}`} keyboard fallbackBack={back}>
      {(d) => {
        const item = d.items.find((i) => i.id === itemId);
        if (!item) return <><PageHeader back={back} /><EmptyState title="Não encontrado">Esse item não está mais na lista.</EmptyState></>;
        return (
          <>
            <PageHeader title="Editar item" subtitle={d.name} back={back} />
            <ItemForm item={item} d={d} />
          </>
        );
      }}
    </Screen>
  );
}

const reais = (cents: number | null) => (cents ? centsToInput(cents) : "");

/** What is asked about the purchase follows its situation. */
function ItemForm({ item, d }: { item: Item; d: Data }) {
  const { run, pending, state } = useAction("updateItem");
  const status: Status = item.status === "cart" ? "bought" : item.status;
  const [f, set] = useFields({
    name: item.name,
    section: item.section ?? "",
    quantity: item.quantity ?? "",
    // Back to "falta", a price paid stays as what it should cost.
    estimate: reais(item.estimateCents ?? (status === "todo" ? item.priceCents : null)),
    url: item.url ?? "",
    status,
    price: reais(item.priceCents),
    boughtBy: item.boughtBy ?? d.people[0]?.value ?? "",
    note: item.note ?? "",
    on: item.on ?? d.today,
  });
  return (
    <Stack gap={20}>
      <Field label="Nome"><Input value={f.name} onChangeText={set("name")} maxLength={120} /></Field>
      <Field label="Seção"><Suggested label="Seção" value={f.section} onChange={set("section")} options={d.sections} placeholder="Cozinha" /></Field>
      <Pair>
        <Field label="Quantidade"><Input value={f.quantity} onChangeText={set("quantity")} maxLength={40} placeholder="2 jogos" /></Field>
        <Field label="Preço estimado"><Input value={f.estimate} onChangeText={set("estimate")} keyboardType="decimal-pad" placeholder="0,00" /></Field>
      </Pair>
      <Field label="Link"><Input value={f.url} onChangeText={set("url")} maxLength={2000} placeholder="https://" keyboardType="url" autoCapitalize="none" autoCorrect={false} /></Field>
      <Field label="Situação">
        <Segmented<Status> label="Situação" value={f.status} onChange={set("status")} options={[{ value: "todo", label: "Falta" }, { value: "bought", label: "Comprado" }, { value: "gift", label: "Presente" }]} />
      </Field>
      {f.status === "bought" ? (
        <>
          <Pair>
            <Field label="Quanto pagou"><Input value={f.price} onChangeText={set("price")} keyboardType="decimal-pad" placeholder="0,00" /></Field>
            <Field label="Comprado em"><DateInput value={f.on} onChange={set("on")} label="Comprado em" /></Field>
          </Pair>
          {d.people.length > 1 ? <Field label="Quem comprou"><Segmented label="Quem comprou" value={f.boughtBy} onChange={set("boughtBy")} options={d.people} /></Field> : null}
        </>
      ) : null}
      {f.status === "gift" ? (
        <Pair>
          <Field label="De quem foi"><Input value={f.note} onChangeText={set("note")} maxLength={80} placeholder="Tia Lúcia" /></Field>
          <Field label="Ganhamos em"><DateInput value={f.on} onChange={set("on")} label="Ganhamos em" /></Field>
        </Pair>
      ) : null}
      <FormMessage state={state} />
      <Button pending={pending} onPress={() => run({ id: item.id, ...f })}>Salvar item</Button>
    </Stack>
  );
}
