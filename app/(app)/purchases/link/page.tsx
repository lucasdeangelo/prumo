import { pasteLinkAction } from "@/app/(app)/purchases/actions";
import { PageHeader } from "@/components/app/bits";
import { SaveLinkForm, type LinkTarget } from "@/components/app/purchase-forms";
import { Card } from "@/components/ui/card";
import { Input, SubmitButton } from "@/components/ui/form";
import { requireUser } from "@/lib/auth/session";
import { linkTargets, loadPurchasesHome, previewLink, purchaseCtx } from "@/lib/application/purchases";
import { DomainError } from "@/lib/application/transactions";
import { todayIn } from "@/lib/domain/dates";
import { cheapest } from "@/lib/domain/purchases";
import { currentSpace } from "@/lib/space";

export const metadata = { title: "Salvar link · Prumo" };

export default async function SaveLinkPage({ searchParams }: { searchParams: Promise<{ url?: string; plano?: string; erro?: string }> }) {
  const { url, plano, erro } = await searchParams;
  const { user } = await requireUser();
  const ctx = await purchaseCtx(user.id, await currentSpace());

  if (!url) {
    return (
      <div className="grid gap-4">
        <PageHeader title="Salvar link" back={plano ? `/purchases/${plano}` : "/purchases"} />
        <form action={pasteLinkAction} className="grid gap-3">
          {plano ? <input type="hidden" name="plano" value={plano} /> : null}
          <Input name="url" type="text" inputMode="url" placeholder="https://" required autoFocus aria-label="Link do produto" />
          {erro ? <p role="alert" className="rounded-[10px] bg-danger-bg px-3 py-2.5 text-sm text-danger">Cole um link de produto, começando com https://</p> : null}
          <SubmitButton pendingText="Lendo a página…" className="w-full">Ler o link</SubmitButton>
        </form>
      </div>
    );
  }

  let preview;
  try {
    preview = await previewLink(url);
  } catch (error) {
    return (
      <div className="grid gap-4">
        <PageHeader title="Salvar link" back="/purchases" />
        <p role="alert" className="rounded-[10px] bg-danger-bg px-3 py-2.5 text-sm text-danger">{error instanceof DomainError ? error.message : "Não conseguimos abrir esse link."}</p>
      </div>
    );
  }
  // Plans of both spaces: the link goes wherever the plan is, whichever space is open now.
  const spaces = ctx.household?.partner ? ([ctx.space, ctx.space === "meu" ? "nosso" : "meu"] as const) : (["meu"] as const);
  const loaded = await Promise.all(spaces.map(async (space) => {
    const c = { ...ctx, space };
    const [plans, home] = await Promise.all([linkTargets(c), loadPurchasesHome(c, todayIn())]);
    return plans.map((p) => {
      const links = home.links.filter((l) => l.plan_id === p.id);
      return { id: p.id, name: p.name, mode: p.mode, kind: p.kind, links: links.length, cheapestCents: cheapest(links)?.price_cents ?? null, space: ctx.household?.partner ? space : undefined } satisfies LinkTarget;
    });
  }));
  const targets: LinkTarget[] = loaded.flat();
  // Coming from a plan ("Adicionar outro link"): that plan first.
  if (plano) targets.sort((a, b) => (a.id === plano ? -1 : b.id === plano ? 1 : 0));

  return (
    <div className="grid gap-4">
      <PageHeader title="Salvar link" back={plano ? `/purchases/${plano}` : "/purchases"} />
      <Card className="grid gap-3">
        {preview.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- store images come from any host
          <img src={preview.imageUrl} alt="" referrerPolicy="no-referrer" className="mx-auto max-h-44 w-auto rounded-[10px] object-contain" />
        ) : null}
        <p className="text-[13px] text-muted-foreground">{preview.store}</p>
        <p className="truncate text-[13px] text-muted-foreground">{preview.url}</p>
      </Card>
      <SaveLinkForm url={preview.url} title={preview.title} priceCents={preview.priceCents} store={preview.store} image={preview.imageUrl} targets={targets} fetched={preview.fetched} />
    </div>
  );
}
