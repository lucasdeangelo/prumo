"use client";

import { useSyncExternalStore } from "react";

/** Where a tapped link is taking the person, so tabs and filters light up before the screen arrives. */
type Going = { group: string; href: string } | null;

let going: Going = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

export function setGoing(next: Going) {
  clearTimeout(timer);
  if (next) timer = setTimeout(() => setGoing(null), 15_000);
  if (going === next) return;
  going = next;
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** The link of this group on its way, or null. */
export function useGoing(group: string): string | null {
  return useSyncExternalStore(subscribe, () => (going?.group === group ? going.href : null), () => null);
}
