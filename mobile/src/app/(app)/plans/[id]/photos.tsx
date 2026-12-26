import { PageHeader, Stack, Txt } from "@/ui/kit";
import { EmptyBox, PlanScreen } from "@/ui/planning";
import { PhotoTiles, UploadChip } from "@/ui/planning-files";

export default function PlanningPhotos() {
  return (
    <PlanScreen>
      {({ planning }) => {
        const photos = planning.files.filter((f) => f.kind === "photo");
        const own = photos.filter((f) => !f.item_id && !f.stop_id);
        const others = photos.filter((f) => f.item_id || f.stop_id);
        return (
          <>
            <PageHeader title="Fotos" subtitle={planning.name} back={`/plans/${planning.id}`} />
            <Stack gap={8}>
              {own.length > 0 ? <PhotoTiles photos={own} /> : <EmptyBox>A primeira foto daqui vira a capa do planejamento.</EmptyBox>}
              <UploadChip planningId={planning.id} photosOnly label="+ Adicionar fotos" />
            </Stack>
            {others.length > 0 ? (
              <Stack gap={8}>
                <Txt size={16} weight="semibold">Do checklist e do roteiro</Txt>
                <PhotoTiles photos={others} />
              </Stack>
            ) : null}
          </>
        );
      }}
    </PlanScreen>
  );
}
