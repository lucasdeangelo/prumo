import { NextResponse } from "next/server";

import { enqueueDueNotifications } from "@/lib/application/notifications";
import { refreshDuePrices } from "@/lib/application/purchases";
import { getServerEnv } from "@/lib/env.server";
import { safeEqual } from "@/lib/internal/auth";

export const dynamic = "force-dynamic";

/** Daily safety net for reminders (e.g. Vercel Cron). Idempotent: dedupe keys prevent duplicates. */
export async function GET(request: Request) {
  const secret = getServerEnv().CRON_SECRET;
  const auth = request.headers.get("authorization") ?? "";
  if (!secret || !safeEqual(auth, `Bearer ${secret}`)) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }
  const notifications = await enqueueDueNotifications();
  // Compras: the daily price check of saved product links (and the price-drop notices).
  const prices = await refreshDuePrices().catch((error: unknown) => ({ error: error instanceof Error ? error.message : "falhou" }));
  return NextResponse.json({ ...notifications, prices });
}
