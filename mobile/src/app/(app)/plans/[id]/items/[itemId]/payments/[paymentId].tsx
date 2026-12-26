import { formatDayLabel, formatDayShort } from "@domain/dates";
import { formatBRL } from "@domain/money";
import { useLocalSearchParams } from "expo-router";
import { View } from "react-native";

import { useAction } from "@/lib/query";
import { Button, EmptyState, FormMessage, PageHeader, Stack, Txt } from "@/ui/kit";
import { cardBox, type Debit, type Opened } from "@/ui/planning";
import { ConfirmDelete, LinkDebitForm, PayForm } from "@/ui/planning-forms";
import { Screen } from "@/ui/screen";
import { colors } from "@/ui/theme";

type Data = Opened & { debits: Debit[] };

export default function PlanningPayment() {
  const { id, itemId, paymentId } = useLocalSearchParams<{ id: string; itemId: string; paymentId: string }>();
  const back = `/plans/${id}/items/${itemId}`;
  return (
    <Screen<Data> path={`plans/${id}/items/${itemId}/payments/${paymentId}`} keyboard gap={24} fallbackBack={back}>
      {({ planning, crew, me, today, debits }) => {
        const item = planning.items.find((i) => i.id === itemId);
        const payment = item?.payments.find((p) => p.id === paymentId);
        if (!item || !payment) return <><PageHeader back={back} /><EmptyState title="Não encontrado">Essa parcela não existe mais.</EmptyState></>;
        const payer = crew.find((c) => c.userId === payment.paid_by)?.person;
        const status = payment.paid_on
          ? `Pago em ${formatDayLabel(payment.paid_on)}${payer && crew.length > 1 ? ` por ${payer.name}` : ""}`
          : payment.due_on ? `Vence ${formatDayLabel(payment.due_on)}` : "Sem data marcada";
        return (
          <>
            <PageHeader title={payment.label} subtitle={item.title} back={back} />
            <View style={cardBox}>
              <Txt size={26} weight="medium" tabular lh={34} tracking={-0.52}>{formatBRL(payment.amount_cents)}</Txt>
              <Txt size={13} color={colors.mutedForeground}>{status}</Txt>
              {payment.transaction_id ? <Txt size={13} style={{ marginTop: 8 }}>Ligado a “{payment.merchant ?? "débito"}”{payment.account_label ? `, ${payment.account_label}` : ""}{payment.paid_on ? `, ${formatDayShort(payment.paid_on)}` : ""}.</Txt> : null}
            </View>

            {payment.transaction_id ? (
              <Once action="unlinkPayment" id={payment.id} label="Desligar do débito" />
            ) : (
              <>
                {payment.paid_on ? <Once action="unpayPayment" id={payment.id} label="Voltar para “a pagar”" /> : (
                  <Stack gap={12}>
                    <Txt size={16} weight="semibold">Marcar como paga</Txt>
                    <PayForm paymentId={payment.id} today={today} me={me} crew={crew} />
                  </Stack>
                )}
                <Stack gap={12} style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 20 }}>
                  <Txt size={16} weight="semibold">Ligar a uma movimentação</Txt>
                  {debits.length > 0 ? <LinkDebitForm planningId={planning.id} itemId={item.id} paymentId={payment.id} debits={debits} /> : <Txt size={14} color={colors.mutedForeground}>Nenhum débito seu parecido com este por perto da data. Quando ele aparecer nas suas movimentações, volte aqui.</Txt>}
                </Stack>
              </>
            )}
            <ConfirmDelete action="deletePayment" fields={{ id: payment.id, planning: planning.id, item: item.id }} to={back} label="Apagar parcela" question={`Apagar “${payment.label}”? Se já foi paga, ela sai do que está pago.`} />
          </>
        );
      }}
    </Screen>
  );
}

function Once({ action, id, label }: { action: string; id: string; label: string }) {
  const { run, pending, state } = useAction(action);
  return (
    <Stack gap={8}>
      <FormMessage state={state} />
      <Button variant="outline" pending={pending} onPress={() => run({ id })}>{label}</Button>
    </Stack>
  );
}
