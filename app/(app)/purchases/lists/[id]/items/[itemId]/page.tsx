import { notFound } from "next/navigation";

import { PageHeader } from "@/components/app/bits";
import { EditItemForm } from "@/components/app/purchase-forms";
import { requireUser } from "@/lib/auth/session";
import { getList, purchaseCtx } from "@/lib/application/purchases";
import { DomainError } from "@/lib/application/transactions";
import { instantToDate, todayIn } from "@/lib/domain/dates";
import { currentSpace } from "@/lib/space";

export const metadata = { title: "Editar item · Prumo" };

export default async function EditListItemPage({ params }: { params: Promise<{ id: string; itemId: string }> }) {
  const { id, itemId } = await params;
  const { user } = await requireUser();
  const ctx = await purchaseCtx(user.id, await currentSpace());
  const { list, items } = await getList(ctx, id).catch((error) => {
    if (error instanceof DomainError) notFound();
    throw error;
  });
  const item = items.find((i) => i.id === itemId);
  if (!item || list.kind !== "diverse") notFound();
  const house = ctx.household;
  const people = list.space === "nosso" && house?.partner ? [house.me, house.partner].map((m) => ({ value: m.userId, label: m.name })) : [];
  const today = todayIn();
  const status = item.status === "cart" ? "bought" : item.status;
  return (
    <div className="grid gap-5">
      <PageHeader title="Editar item" subtitle={list.name} back={`/purchases/lists/${list.id}`} />
      <EditItemForm
        item={{
          id: item.id,
          name: item.name,
          section: item.section,
          quantity: item.quantity,
          // Back to "falta", a price paid stays as what it should cost.
          estimateCents: item.estimate_cents ?? (status === "todo" ? item.price_cents : null),
          url: item.url,
          status,
          priceCents: item.price_cents,
          boughtBy: item.bought_by ?? user.id,
          note: item.note,
          on: item.bought_at ? instantToDate(item.bought_at) : today,
        }}
        sections={[...new Set(items.flatMap((i) => (i.section ? [i.section] : [])))]}
        people={people}
        today={today}
      />
    </div>
  );
}
