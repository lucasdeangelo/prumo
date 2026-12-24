import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it, vi } from "vitest";

import { routeKind } from "@/lib/client/route-kind";
import { createSaves } from "@/lib/domain/saves";

const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

describe("saves queue", () => {
  it("saves one at a time, in the order of the taps", async () => {
    const saves = createSaves([0]);
    const log: string[] = [];
    const slow = (name: string) => async () => {
      log.push(`${name} starts`);
      await settle();
      log.push(`${name} ends`);
    };
    saves.add(slow("a"));
    saves.add(slow("b"));
    expect(saves.get().pending).toBe(2);
    await vi.waitFor(() => expect(saves.get().pending).toBe(0));
    expect(log).toEqual(["a starts", "a ends", "b starts", "b ends"]);
  });

  it("keeps the tapped value until a refresh that already has it", async () => {
    const saves = createSaves([0]);
    const first = saves.add(async () => {});
    await vi.waitFor(() => expect(saves.get().saved).toBe(first));
    const second = saves.add(async () => {});
    saves.confirm(first); // the refresh started before the second tap
    expect(first > saves.get().confirmed).toBe(false);
    expect(second > saves.get().confirmed).toBe(true);
    saves.confirm(second);
    saves.confirm(first); // a late refresh never goes back
    expect(saves.get().confirmed).toBe(second);
  });

  it("tries again, then stops and waits, without losing the ones behind", async () => {
    const saves = createSaves([0, 1]);
    let online = false;
    const calls: string[] = [];
    saves.add(async () => {
      calls.push("a");
      if (!online) throw new Error("offline");
    });
    saves.add(async () => {
      calls.push("b");
    });
    await vi.waitFor(() => expect(saves.get().stuck).toBe(true));
    expect(calls).toEqual(["a", "a"]);
    expect(saves.get()).toMatchObject({ pending: 2, saved: 0 });
    saves.add(async () => {
      calls.push("c"); // still stopped: joins the line
    });
    await settle();
    expect(calls).toEqual(["a", "a"]);
    online = true;
    saves.retry();
    await vi.waitFor(() => expect(saves.get().pending).toBe(0));
    expect(calls).toEqual(["a", "a", "a", "b", "c"]);
    expect(saves.get().stuck).toBe(false);
  });

  it("giving up asks for the server's version of the screen", async () => {
    const saves = createSaves([0]);
    const ticket = saves.add(async () => {
      throw new Error("no");
    });
    await vi.waitFor(() => expect(saves.get().stuck).toBe(true));
    saves.discard();
    expect(saves.get()).toMatchObject({ pending: 0, stuck: false, saved: ticket, confirmed: 0 });
  });
});

describe("outline of the next screen", () => {
  it.each([
    ["/overview", "tab"],
    ["/monthly/2026-12", "tab"],
    ["/plans", "tab"],
    ["/plans/abc", "inner"],
    ["/plans/abc/items/new", "form"],
    ["/transactions/new", "form"],
    ["/purchases/lists/abc", "inner"],
    ["/purchases/link", "form"],
  ] as const)("%s → %s", (path, kind) => expect(routeKind(path)).toBe(kind));
});

// Rules a new screen or action has to follow (README, "Resposta no toque").
const APP = join(__dirname, "..", "app", "(app)");
const walk = (dir: string): string[] => readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? [join(dir, name), ...walk(join(dir, name))] : []));
const has = (dir: string, file: string) => readdirSync(dir).includes(file);

describe("rules of the app folder", () => {
  it("no loading.tsx: NextOutline covers the wait, and React would hold each of them for 300 ms", () => {
    expect([APP, ...walk(APP)].filter((dir) => has(dir, "loading.tsx")).map((dir) => relative(APP, dir))).toEqual([]);
  });

  it("actions refresh through lib/changed, never revalidatePath", () => {
    const files = [APP, ...walk(APP)].flatMap((dir) => readdirSync(dir).filter((f) => f.endsWith("actions.ts")).map((f) => join(dir, f)));
    expect(files.length).toBeGreaterThan(8);
    expect(files.filter((f) => readFileSync(f, "utf8").includes("revalidatePath")).map((f) => relative(APP, f))).toEqual([]);
  });
});
