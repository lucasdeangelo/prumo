import { openPlanning } from "@/app/(app)/plans/load";
import { PageHeader } from "@/components/app/bits";
import { PhotoTiles } from "@/components/app/planning-attach";
import { emptyBox } from "@/components/app/planning-bits";
import { UploadChip } from "@/components/app/planning-upload";

export const metadata = { title: "Fotos · Prumo" };

export default async function PlanningPhotosPage({ params }: { params: Promise<{ id: string }> }) {
  const { planning } = await openPlanning((await params).id);
  const photos = planning.files.filter((f) => f.kind === "photo");
  const own = photos.filter((f) => !f.item_id && !f.stop_id);
  const others = photos.filter((f) => f.item_id || f.stop_id);
  return (
    <div className="grid gap-5">
      <PageHeader title="Fotos" subtitle={planning.name} back={`/plans/${planning.id}`} />
      <section className="grid gap-2">
        {own.length > 0 ? <PhotoTiles photos={own} /> : <p className={emptyBox}>A primeira foto daqui vira a capa do planejamento.</p>}
        <div><UploadChip planningId={planning.id} photosOnly label="+ Adicionar fotos" /></div>
      </section>
      {others.length > 0 ? (
        <section className="grid gap-2">
          <h2 className="text-base font-semibold">Do checklist e do roteiro</h2>
          <PhotoTiles photos={others} />
        </section>
      ) : null}
    </div>
  );
}
