import "server-only";

import { APP_RELEASE } from "@/lib/app-release";
import { appNotice, noticeHour, versionedApk, type AppRelease } from "@/lib/domain/app-release";
import { getServerEnv } from "@/lib/env.server";
import { createAdminClient } from "@/lib/supabase/admin";

/** Versions this process already knows were announced; the database remembers across restarts. */
let settled = 0;

/** The APK of this very version is on the download link: the server goes up a little before the file does. */
async function published(url: string): Promise<boolean> {
  const response = await fetch(url, { method: "HEAD", redirect: "manual", signal: AbortSignal.timeout(8000) });
  return response.status === 200 && (response.headers.get("content-type") ?? "").includes("android.package-archive");
}

/**
 * "Saiu uma versão nova do app", on WhatsApp, once per version. Called with the reminders (about once a
 * minute). Everyone goes in the same insert, so the version is either announced or not: who links
 * WhatsApp later does not get old news.
 */
export async function announceApp(users: string[], now = new Date(), release: AppRelease = APP_RELEASE): Promise<number> {
  if (!release.announce || settled >= release.versionCode || users.length === 0 || !noticeHour(now)) return 0;
  const admin = createAdminClient();
  const key = `app:${release.versionCode}`;
  const { data, error } = await admin.from("notification_outbox").select("id").eq("dedupe_key", key).limit(1);
  if (error) throw new Error(`Falha ao conferir o aviso do app: ${error.message}`);
  if (data.length > 0) {
    settled = release.versionCode;
    return 0;
  }
  const site = getServerEnv().APP_URL?.replace(/\/$/, "");
  if (!site || !(await published(`${site}${versionedApk(release)}`))) return 0;
  const { error: failed } = await admin.from("notification_outbox").insert(
    users.map((userId) => ({ user_id: userId, channel: "whatsapp", type: "app_release", payload: { text: appNotice(release, site) }, scheduled_for: now.toISOString(), dedupe_key: key })),
  );
  // 23505: another process announced it in the meantime.
  if (failed && failed.code !== "23505") throw new Error(`Falha ao enfileirar o aviso do app: ${failed.message}`);
  settled = release.versionCode;
  return failed ? 0 : users.length;
}
