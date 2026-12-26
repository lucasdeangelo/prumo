// The Android app on the server (deploy/download/prumo.apk). Raise both numbers with every new APK
// (the same as mobile/app.json): installed apps compare their versionCode and offer the update.
export const APP_RELEASE = {
  version: "3.1.0",
  versionCode: 10,
  path: "/download/prumo.apk",
  notes: ["Planejamentos no app: viagens, eventos e festas, na nova aba Planos", "Segure um item do checklist ou um convidado para arrastar ou apagar", "Investimentos agora abre pelo Início"],
} as const;
