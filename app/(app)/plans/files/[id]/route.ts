import { NextResponse } from "next/server";
import { z } from "zod";

import { readFile } from "@/lib/application/planning";
import { purchaseCtx } from "@/lib/application/purchases";
import { DomainError } from "@/lib/application/transactions";
import { getSessionUser } from "@/lib/auth/session";
import { currentSpace } from "@/lib/space";

export const dynamic = "force-dynamic";

/** A photo or attachment of a planning, for whoever can see the planning. The bucket itself is private. */
export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) return NextResponse.json({ error: "Arquivo não encontrado" }, { status: 404 });
  try {
    const file = await readFile(await purchaseCtx(session.id, await currentSpace()), id);
    return new NextResponse(file.body, {
      headers: {
        "Content-Type": file.mime,
        "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(file.name)}`,
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
        // The content behind an id never changes; only this person's browser keeps it.
        "Cache-Control": "private, max-age=86400, immutable",
      },
    });
  } catch (error) {
    if (error instanceof DomainError) return NextResponse.json({ error: "Arquivo não encontrado" }, { status: 404 });
    throw error;
  }
}
