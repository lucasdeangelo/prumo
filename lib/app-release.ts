// The Android app on the server (deploy/download/prumo.apk). Raise both numbers with every new APK
// (the same as mobile/app.json): installed apps compare their versionCode and offer the update.
export const APP_RELEASE = {
  version: "2.1.0",
  versionCode: 7,
  path: "/download/prumo.apk",
  notes: ["Nova aba Compras: planos, links de produto e listas", "Assinaturas agora ficam dentro de Mês", "Ajustes abre pela foto do casal no Início"],
} as const;
