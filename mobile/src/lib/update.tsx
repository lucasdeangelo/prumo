import { useQuery } from "@tanstack/react-query";
import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";
import { useEffect, useState } from "react";
import { Linking, Platform } from "react-native";

import { config } from "./config";

type Release = { version: string; versionCode: number; path: string; notes: string[] };

const DISMISSED_KEY = "prumo.update.dismissed";

/** What is installed on this phone (mobile/app.json). */
export const installed = {
  version: Constants.expoConfig?.version ?? "",
  versionCode: Number(Constants.expoConfig?.android?.versionCode ?? 0),
};

async function fetchRelease(): Promise<Release | null> {
  if (!config.apiUrl) return null;
  const response = await fetch(`${config.apiUrl}/api/app-version`, { headers: { Accept: "application/json" } });
  if (!response.ok) return null;
  const body = (await response.json()) as Partial<Release>;
  return typeof body.versionCode === "number" && typeof body.version === "string" && typeof body.path === "string" ? { version: body.version, versionCode: body.versionCode, path: body.path, notes: Array.isArray(body.notes) ? body.notes.filter((n) => typeof n === "string").slice(0, 5) : [] } : null;
}

/**
 * A newer APK on the server ("Nova versão do Prumo"). Checked when the app opens and every few
 * hours. "Agora não" hides it until the next version.
 */
export function useAppUpdate() {
  const { data } = useQuery({ queryKey: ["app-version"], queryFn: fetchRelease, staleTime: 6 * 3600_000, gcTime: 24 * 3600_000, retry: 1, enabled: Platform.OS === "android" });
  const [dismissed, setDismissed] = useState<number | null>(null);
  useEffect(() => {
    SecureStore.getItemAsync(DISMISSED_KEY).then((v) => setDismissed(Number(v) || 0)).catch(() => setDismissed(0));
  }, []);
  const release = data && installed.versionCode > 0 && data.versionCode > installed.versionCode ? data : null;
  return {
    release,
    show: Boolean(release && dismissed !== null && dismissed < release.versionCode),
    download: () => {
      if (release) Linking.openURL(`${config.apiUrl}${release.path}`).catch(() => {});
    },
    dismiss: () => {
      if (!release) return;
      setDismissed(release.versionCode);
      SecureStore.setItemAsync(DISMISSED_KEY, String(release.versionCode)).catch(() => {});
    },
  };
}
