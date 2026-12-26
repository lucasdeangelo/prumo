// The Android app on the server (deploy/download/prumo.apk). Raise both numbers with every new APK
// (the same as mobile/app.json): installed apps compare their versionCode and offer the update.
export const APP_RELEASE = {
  version: "3.0.0",
  versionCode: 9,
  path: "/download/prumo.apk",
  notes: ["O app responde na hora ao toque, sem esperar o servidor", "Sem conexão, tenta salvar de novo o que você mudou", "Tela de carregamento só com o logo"],
} as const;
