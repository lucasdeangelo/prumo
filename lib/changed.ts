import "server-only";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { IN_PLACE } from "@/lib/domain/saves";

const inPlace = (form?: FormData) => form?.get(IN_PLACE) === "1";

/**
 * Call it in every action that saves something. The browser keeps visited screens to reopen them at
 * once; this throws the old ones away and brings the current one back updated, in the same answer.
 * One-tap controls (TapForm) already show the result and refresh once at the end, so nothing to do.
 */
export function changed(form?: FormData) {
  if (!inPlace(form)) revalidatePath("/", "layout");
}

/** changed() and on to a screen. A one-tap control stays where it is. */
export function changedTo(form: FormData, path: string) {
  if (inPlace(form)) return;
  changed();
  redirect(path);
}
