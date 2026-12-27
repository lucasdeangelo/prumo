import type { AppRelease } from "@/lib/domain/app-release";

// The Android app on the server (deploy/download/prumo.apk). Raise both numbers with every new APK
// (the same as mobile/app.json): installed apps compare their versionCode and offer the update, and the
// bot tells everyone once deploy/download/prumo-<version>.apk is there (lib/application/app-notice.ts).
export const APP_RELEASE: AppRelease = {
  version: "3.1.0",
  versionCode: 10,
  path: "/download/prumo.apk",
  announce: false, // Published before the notice existed. Put `true` in the next one.
  notes: ["Planejamentos no app: viagens, eventos e festas, na nova aba Planos", "Segure um item do checklist ou um convidado para arrastar ou apagar", "Investimentos agora abre pelo Início"],
};
