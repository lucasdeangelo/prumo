"use client";

import * as React from "react";

import { addFileAction, type FormState } from "@/app/(app)/plans/actions";
import { FormMessage } from "@/components/ui/form";
import { FILE_LIMIT_BYTES } from "@/lib/domain/planning";
import { cn } from "@/lib/utils";

const MAX_SIDE = 1600;

/**
 * Photos leave the device at most 1600px wide, redrawn as JPEG. That also drops the metadata the
 * camera wrote, where the photo was taken included. What the browser cannot draw goes as it is, and
 * the server decides.
 */
async function lighter(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  try {
    const image = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    return blob ? new File([blob], `${file.name.replace(/\.\w+$/, "") || "Foto"}.jpg`, { type: "image/jpeg" }) : file;
  } catch {
    return file;
  }
}

/** Dashed chip that picks files and sends them one by one. */
export function UploadChip({ planningId, itemId, stopId, photosOnly, label, className }: { planningId: string; itemId?: string; stopId?: string; photosOnly?: boolean; label: string; className?: string }) {
  const [state, setState] = React.useState<FormState>(undefined);
  const [busy, startUpload] = React.useTransition();

  function onChange(event: React.ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])];
    event.target.value = "";
    if (files.length === 0) return;
    startUpload(async () => {
      let result: FormState;
      for (const picked of files) {
        const file = await lighter(picked);
        if (file.size > FILE_LIMIT_BYTES) {
          result = { error: "O arquivo passa de 10 MB." };
          break;
        }
        const data = new FormData();
        data.set("planning", planningId);
        if (itemId) data.set("item", itemId);
        if (stopId) data.set("stop", stopId);
        data.set("file", file);
        // The request itself can fail (offline, too large for the proxy), and that is not an answer.
        result = await addFileAction(undefined, data).catch(() => ({ error: "Não deu para enviar. Confira a conexão e tente de novo." }));
        if (result?.error) break;
      }
      React.startTransition(() => setState(result?.error ? result : undefined));
    });
  }

  return (
    <span className="inline-grid gap-2">
      <label className={cn("inline-flex min-h-11 cursor-pointer items-center justify-self-start rounded-full border border-dashed border-[#a9ada6] bg-card px-4 text-[13px] font-medium has-focus-visible:ring-2 has-focus-visible:ring-ring", busy && "pointer-events-none opacity-60", className)}>
        <input type="file" multiple disabled={busy} accept={photosOnly ? "image/*" : "image/*,application/pdf"} onChange={onChange} className="sr-only" />
        {busy ? "Enviando…" : label}
      </label>
      <FormMessage state={state} />
    </span>
  );
}
