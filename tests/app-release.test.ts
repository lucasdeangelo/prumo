import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { APP_RELEASE } from "@/lib/app-release";
import { appNotice, noticeHour, versionedApk } from "@/lib/domain/app-release";

describe("app releases", () => {
  it("has the same version as the app that is built", () => {
    const { expo } = JSON.parse(readFileSync("mobile/app.json", "utf8")) as { expo: { version: string; android: { versionCode: number } } };
    expect([APP_RELEASE.version, APP_RELEASE.versionCode]).toEqual([expo.version, expo.android.versionCode]);
  });

  it("says what is new, with the link", () => {
    const text = appNotice({ version: "9.1.0", versionCode: 91, path: "/download/prumo.apk", announce: true, notes: ["Uma novidade"] }, "https://prumo.example");
    expect(text).toContain("versão 9.1.0");
    expect(text).toContain("• Uma novidade");
    expect(text).toContain("https://prumo.example/download/prumo.apk");
    expect(versionedApk({ version: "9.1.0" })).toBe("/download/prumo-9.1.0.apk");
  });

  it("waits for daytime in São Paulo", () => {
    expect(noticeHour(new Date("2026-12-27T11:59:00Z"))).toBe(false); // 8:59
    expect(noticeHour(new Date("2026-12-27T12:00:00Z"))).toBe(true); // 9:00
    expect(noticeHour(new Date("2026-12-27T23:59:00Z"))).toBe(true); // 20:59
    expect(noticeHour(new Date("2026-12-28T00:00:00Z"))).toBe(false); // 21:00
    expect(noticeHour(new Date("2026-12-28T03:00:00Z"))).toBe(false); // midnight
  });
});
