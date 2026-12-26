// Links, photos and attachments of an item, of a stop or of the planning itself.
import { FILE_LIMIT_BYTES } from "@domain/planning";
import { getDocumentAsync, type DocumentPickerAsset } from "expo-document-picker";
import { Directory, File, Paths } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as Sharing from "expo-sharing";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { toBase64 } from "@/lib/base64";
import { useAction, useTaps } from "@/lib/query";

import { ClipIcon, LinkIcon, PlusIcon, XIcon } from "./icons";
import { Button, Field, FormMessage, Input, ListGroup, Press, Row, SectionHeader, Stack, Txt } from "./kit";
import { Photo, usePrivateFile, type PlanFile, type PlanLink } from "./planning";
import { openUrl } from "./purchases";
import { colors, radius } from "./theme";

/** Small "x" that removes a row on the tap. */
export function RemoveButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" }, pressed && { backgroundColor: colors.muted }]}>
      <XIcon size={16} color={colors.mutedForeground} strokeWidth={1.8} />
    </Pressable>
  );
}

/** "Adicionar X" row that opens its form in place. */
export function AddRow({ label, open: initial = false, children }: { label: string; open?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(initial);
  return (
    <View style={{ borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16 }}>
        <PlusIcon size={16} color={colors.primary} strokeWidth={1.8} />
        <Txt size={15} weight="medium" color={colors.primary}>{label}</Txt>
      </Pressable>
      {open ? <View style={{ borderTopWidth: 1, borderTopColor: colors.border, padding: 16 }}>{children}</View> : null}
    </View>
  );
}

type Parent = { itemId?: string; stopId?: string };
const parentFields = ({ itemId, stopId }: Parent) => ({ item: itemId, stop: stopId });

export function LinksSection({ links, ...parent }: { links: PlanLink[] } & Parent) {
  const removal = useTaps("deletePlanLink");
  const shown = links.filter((l) => !removal.tapped(l.id));
  return (
    <Stack gap={8}>
      <SectionHeader title="Links" />
      {shown.length > 0 ? (
        <ListGroup>
          {shown.map((l) => (
            <Row key={l.id} gap={4} style={{ paddingRight: 4 }}>
              <Press onPress={() => openUrl(l.url)} style={{ flex: 1, minHeight: 56, flexDirection: "row", alignItems: "center", gap: 12, paddingLeft: 16, paddingVertical: 10 }}>
                <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: colors.subtle, alignItems: "center", justifyContent: "center" }}><LinkIcon size={16} color={colors.mutedForeground} strokeWidth={1.8} /></View>
                <View style={{ flex: 1 }}>
                  <Txt size={15} numberOfLines={1}>{l.title}</Txt>
                  {l.note ? <Txt size={13} color={colors.mutedForeground} numberOfLines={1}>{l.note}</Txt> : null}
                </View>
                <Txt size={13} weight="medium" color={colors.primary}>Abrir ↗</Txt>
              </Press>
              <RemoveButton label={`Tirar o link ${l.title}`} onPress={() => removal.tap(l.id, "gone", { id: l.id })} />
            </Row>
          ))}
        </ListGroup>
      ) : null}
      <AddRow label="Adicionar link"><LinkForm {...parent} /></AddRow>
    </Stack>
  );
}

function LinkForm(parent: Parent) {
  const { run, pending, state } = useAction("addPlanLink");
  const empty = { url: "", title: "", note: "" };
  const [f, setF] = useState(empty);
  const set = (key: keyof typeof f) => (value: string) => setF((x) => ({ ...x, [key]: value }));
  return (
    <Stack>
      <Field label="Link"><Input value={f.url} onChangeText={set("url")} maxLength={2000} placeholder="https://" keyboardType="url" autoCapitalize="none" autoCorrect={false} /></Field>
      <Field label="Título"><Input value={f.title} onChangeText={set("title")} maxLength={160} placeholder="Reserva" /></Field>
      <Field label="Detalhe"><Input value={f.note} onChangeText={set("note")} maxLength={120} placeholder="Código ABC123" /></Field>
      <FormMessage state={state} />
      <Button variant="secondary" pending={pending} onPress={() => run({ ...parentFields(parent), ...f }).then((r) => { if (r?.ok) setF(empty); })}>Salvar link</Button>
    </Stack>
  );
}

const MAX_SIDE = 1600;

/**
 * Photos leave the phone at most 1600px wide, redrawn as JPEG. That also drops the metadata the camera
 * wrote, where the photo was taken included, so one that cannot be redrawn is not sent.
 */
async function lighterPhoto(uri: string): Promise<string> {
  let image = await ImageManipulator.manipulate(uri).renderAsync();
  if (Math.max(image.width, image.height) > MAX_SIDE) {
    const size = image.width >= image.height ? { width: MAX_SIDE } : { height: MAX_SIDE };
    image = await ImageManipulator.manipulate(image).resize(size).renderAsync();
  }
  const { base64 } = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.85, base64: true });
  if (!base64) throw new Error("empty photo");
  return base64;
}

async function contentOf(asset: DocumentPickerAsset): Promise<{ fileName: string; content: string } | { error: string }> {
  try {
    if (asset.mimeType?.startsWith("image/")) return { fileName: `${asset.name.replace(/\.\w+$/, "") || "Foto"}.jpg`, content: await lighterPhoto(asset.uri) };
    const bytes = new Uint8Array(await new File(asset.uri).arrayBuffer());
    if (bytes.length > FILE_LIMIT_BYTES) return { error: "O arquivo passa de 10 MB." };
    return { fileName: asset.name, content: toBase64(bytes) };
  } catch {
    return { error: `Não conseguimos ler “${asset.name}”. Tente outro arquivo.` };
  }
}

/** Dashed chip that picks files and sends them one by one. */
export function UploadChip({ planningId, photosOnly, label, itemId, stopId }: { planningId: string; photosOnly?: boolean; label: string } & Parent) {
  const upload = useAction("addPlanFile");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pick() {
    setError(null);
    const picked = await getDocumentAsync({ type: photosOnly ? "image/*" : ["image/*", "application/pdf"], multiple: true, copyToCacheDirectory: true });
    if (picked.canceled) return;
    setBusy(true);
    try {
      for (const asset of picked.assets) {
        const file = await contentOf(asset);
        const failed = "error" in file ? file.error : (await upload.run({ planning: planningId, ...parentFields({ itemId, stopId }), ...file }))?.error;
        if (failed) return setError(failed);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Stack gap={8}>
      <Press onPress={pick} disabled={busy} style={{ alignSelf: "flex-start", minHeight: 44, justifyContent: "center", borderRadius: radius.full, borderWidth: 1, borderStyle: "dashed", borderColor: "#a9ada6", backgroundColor: colors.card, paddingHorizontal: 16, opacity: busy ? 0.6 : 1 }}>
        <Txt size={13} weight="medium">{busy ? "Enviando…" : label}</Txt>
      </Press>
      <FormMessage state={error ? { error } : null} />
    </Stack>
  );
}

export function PhotoTiles({ photos }: { photos: PlanFile[] }) {
  const removal = useTaps("deletePlanFile");
  const shown = photos.filter((f) => !removal.tapped(f.id));
  if (shown.length === 0) return null;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", margin: -3 }}>
      {shown.map((f) => (
        <View key={f.id} style={{ width: "33.33%", padding: 3 }}>
          <Photo file={f} style={{ width: "100%", aspectRatio: 1, borderRadius: 12 }} />
          <View style={{ position: "absolute", right: 7, top: 7, borderRadius: 22, backgroundColor: "rgba(255,255,255,0.9)" }}>
            <RemoveButton label={`Apagar a foto ${f.name}`} onPress={() => removal.tap(f.id, "gone", { id: f.id })} />
          </View>
        </View>
      ))}
    </View>
  );
}

/** Photos and attachments in one place: photos as tiles, files as chips. */
export function FilesSection({ planningId, files, ...parent }: { planningId: string; files: PlanFile[] } & Parent) {
  const removal = useTaps("deletePlanFile");
  const others = files.filter((f) => f.kind === "attachment" && !removal.tapped(f.id));
  return (
    <Stack gap={8}>
      <SectionHeader title="Fotos e anexos" />
      <PhotoTiles photos={files.filter((f) => f.kind === "photo")} />
      {others.map((f) => <Attachment key={f.id} file={f} onRemove={() => removal.tap(f.id, "gone", { id: f.id })} />)}
      <UploadChip planningId={planningId} label="+ Anexar" {...parent} />
    </Stack>
  );
}

/** The file is private: the app fetches it with the person's credentials and hands it to a PDF reader. */
function Attachment({ file, onRemove }: { file: PlanFile; onRemove: () => void }) {
  const source = usePrivateFile();
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");

  async function open() {
    setState("busy");
    try {
      const { uri, headers } = source(file.id);
      const folder = new Directory(Paths.cache, "planejamentos", file.id);
      folder.create({ intermediates: true, idempotent: true });
      const name = file.name.replace(/[^\p{L}\p{N} ._-]/gu, "_").replace(/(\.pdf)?$/i, ".pdf");
      const saved = await File.downloadFileAsync(uri, new File(folder, name), { headers, idempotent: true });
      await Sharing.shareAsync(saved.uri, { mimeType: file.mime, dialogTitle: file.name });
      setState("idle");
    } catch {
      setState("failed");
    }
  }

  return (
    <Row gap={0} style={{ borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, paddingLeft: 14 }}>
      <Press onPress={open} disabled={state === "busy"} style={{ flex: 1, minHeight: 48, flexDirection: "row", alignItems: "center", gap: 8 }}>
        <ClipIcon size={16} strokeWidth={1.8} />
        <Txt size={13} weight="medium" numberOfLines={1} color={state === "failed" ? colors.danger : colors.foreground} style={{ flex: 1 }}>
          {state === "busy" ? "Abrindo…" : state === "failed" ? `Não deu para abrir ${file.name}. Toque para tentar de novo.` : file.name}
        </Txt>
      </Press>
      <RemoveButton label={`Apagar ${file.name}`} onPress={onRemove} />
    </Row>
  );
}
