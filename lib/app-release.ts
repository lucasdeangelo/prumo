// The Android app on the server (deploy/download/prumo.apk). Raise both numbers with every new APK
// (the same as mobile/app.json): installed apps compare their versionCode and offer the update.
export const APP_RELEASE = {
  version: "2.1.1",
  versionCode: 8,
  path: "/download/prumo.apk",
  notes: ["Compras de volta: planos, links de produto e listas", "Importar extratos de bancos fora do Open Finance", "Telas mais rápidas"],
} as const;
