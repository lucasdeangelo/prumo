// The Android app's releases: what the bot says about them, and when.

export type AppRelease = {
  version: string;
  versionCode: number;
  path: string;
  /** Tell everyone on WhatsApp when its APK is published. False for a release that goes out quietly. */
  announce: boolean;
  notes: readonly string[];
};

/** Published next to the latest one: its presence says this version is really there. */
export const versionedApk = (release: Pick<AppRelease, "version">) => `/download/prumo-${release.version}.apk`;

const hourIn = new Intl.DateTimeFormat("en-US", { hour: "2-digit", hourCycle: "h23", timeZone: "America/Sao_Paulo" });

/** News can wait: from 9 to 21, in São Paulo. */
export function noticeHour(now: Date): boolean {
  const hour = Number(hourIn.format(now));
  return hour >= 9 && hour < 21;
}

export function appNotice(release: AppRelease, site: string): string {
  return [
    `📱 *Saiu a versão ${release.version} do app Prumo!*`,
    "",
    ...release.notes.map((note) => `• ${note}`),
    "",
    `Baixe aqui: ${site}${release.path}`,
    "Instale por cima do app atual, sem desinstalar: seu login continua.",
  ].join("\n");
}
