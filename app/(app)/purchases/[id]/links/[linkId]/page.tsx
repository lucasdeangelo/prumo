import { notFound } from "next/navigation";

import { removeLinkAction } from "@/app/(app)/purchases/actions";
import { PageHeader } from "@/components/app/bits";
import { EditLinkForm } from "@/components/app/purchase-forms";
import { SubmitButton } from "@/components/ui/form";
import { requireUser } from "@/lib/auth/session";
import { getPlan, purchaseCtx } from "@/lib/application/purchases";
import { DomainError } from "@/lib/application/transactions";
import { currentSpace } from "@/lib/space";

export const metadata = { title: "Editar link · Prumo" };

export default async function EditLinkPage({ params }: { params: Promise<{ id: string; linkId: string }> }) {
  const { id, linkId } = await params;
  const { user } = await requireUser();
  const ctx = await purchaseCtx(user.id, await currentSpace());
  const { plan, links } = await getPlan(ctx, id).catch((error) => {
    if (error instanceof DomainError) notFound();
    throw error;
  });
  const link = links.find((l) => l.id === linkId);
  if (!link) notFound();
  return (
    <div className="grid gap-4">
      <PageHeader title={link.store} subtitle={plan.name} back={`/purchases/${plan.id}`} />
      <a href={link.url} target="_blank" rel="noopener noreferrer" className="truncate text-sm">{link.url}</a>
      <EditLinkForm id={link.id} title={link.title} priceCents={link.price_cents} priceNote={link.price_note} details={link.details} />
      <form action={removeLinkAction}>
        <input type="hidden" name="id" value={link.id} />
        <SubmitButton goes="inner" variant="ghost" pendingText="Removendo…" className="w-full text-danger">Remover link</SubmitButton>
      </form>
    </div>
  );
}
