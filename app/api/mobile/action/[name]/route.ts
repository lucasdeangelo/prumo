import { NextResponse } from "next/server";

import { MOBILE_ACTIONS } from "@/lib/mobile/actions";
import { capture, failure, respond, toFormData } from "@/lib/mobile/http";
import { loadScreen } from "@/lib/mobile/screens";

export const dynamic = "force-dynamic";

/**
 * POST /api/mobile/action/<name> with { fields?: {...}, args?: [...] }.
 * Runs the same server action the web form posts to, as the bearer token's user.
 * Answers with { result } or, when the action would navigate, { redirect }.
 *
 * With `screen` (the path the person is on, or "" when unknown), the answer also brings that screen,
 * or the one it goes to, already updated: { screen: { path, data } }. One trip instead of two.
 */
export async function POST(request: Request, ctx: { params: Promise<{ name: string }> }) {
  const { name } = await ctx.params;
  const entry = Object.hasOwn(MOBILE_ACTIONS, name) ? MOBILE_ACTIONS[name as keyof typeof MOBILE_ACTIONS] : null;
  if (!entry) return NextResponse.json({ error: "Ação desconhecida" }, { status: 404 });
  if (!request.headers.get("authorization")) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  let body: { fields?: unknown; args?: unknown[]; screen?: unknown } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    // Actions without input send no body.
  }
  try {
    const outcome = await capture(() => entry(toFormData(body.fields), Array.isArray(body.args) ? body.args : []));
    const next = typeof body.screen !== "string" ? "" : outcome.kind === "redirect" ? outcome.to : body.screen;
    const screen = next && outcome.kind !== "notFound" ? await loadScreen(next) : undefined;
    return respond(outcome, (result) => ({ result: result ?? null, screen }), { screen });
  } catch (error) {
    return failure(error);
  }
}
