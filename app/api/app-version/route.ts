import { NextResponse } from "next/server";

import { APP_RELEASE } from "@/lib/app-release";

/** Public: the latest Android app, so installed apps can offer the update. Nothing about anyone. */
export function GET() {
  return NextResponse.json(APP_RELEASE, { headers: { "Cache-Control": "public, max-age=300" } });
}
