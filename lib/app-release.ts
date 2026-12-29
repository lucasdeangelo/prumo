import type { AppRelease } from "@/lib/domain/app-release";

// The Android app on the server (deploy/download/prumo.apk). Raise both numbers with every new APK
// (the same as mobile/app.json): installed apps compare their versionCode and offer the update, and the
// bot tells everyone once deploy/download/prumo-<version>.apk is there (lib/application/app-notice.ts).
export const APP_RELEASE: AppRelease = {
  version: "3.2.0",
  versionCode: 11,
  path: "/download/prumo.apk",
  announce: true,
  notes: ["Editar item nas listas diversas: seção, data, preço, link e quem comprou", "O que é comprado à noite aparece no dia certo", "Desde a 3.1: Planejamentos no app, na aba Planos"],
};
