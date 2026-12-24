"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { useSaves } from "@/components/app/tap";
import { Passage } from "@/components/ui/form";
import { setGoing } from "@/lib/client/going";
import { routeKind } from "@/lib/client/route-kind";
import { saves } from "@/lib/domain/saves";

/** Away for longer than this (answering the bot on WhatsApp, for instance): the screen updates on the way back. */
const AWAY = 20_000;
/** In the middle of the bank's own window: refreshing the screen would get in the way. */
const BUSY = /^\/connect$/;

/** Screens open from what the browser kept. Here they get fresh data when something changed. */
export function Freshness() {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const { pending, saved, confirmed, stuck } = useSaves();
  const [refreshing, start] = useTransition();
  const covers = useRef(0);

  // The queue is empty: one refresh for everything that was tapped.
  const stale = saved > confirmed && pending === 0;
  useEffect(() => {
    if (!stale || refreshing || !navigator.onLine) return;
    const timer = setTimeout(() => {
      covers.current = saved;
      start(() => router.refresh());
    }, 250);
    return () => clearTimeout(timer);
  }, [stale, saved, refreshing, router]);
  useEffect(() => {
    if (!refreshing && covers.current) saves.confirm(covers.current);
  }, [refreshing]);

  useEffect(() => setGoing(null), [pathname, search]);

  useEffect(() => {
    let left = 0;
    const onVisibility = () => {
      if (document.hidden) left = Date.now();
      else if (left && Date.now() - left > AWAY && navigator.onLine && !BUSY.test(location.pathname)) start(() => router.refresh());
    };
    const onOnline = () => saves.retry();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onOnline);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onOnline);
    };
  }, [router]);

  // Closing the tab now would lose what is still on its way.
  useEffect(() => {
    if (!pending) return;
    const hold = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", hold);
    return () => window.removeEventListener("beforeunload", hold);
  }, [pending]);

  if (!stuck) return null;
  return (
    <div role="alert" className="fixed inset-x-5 top-[max(12px,env(safe-area-inset-top))] z-50 mx-auto grid max-w-md gap-2 rounded-2xl bg-foreground px-4 py-3 text-background shadow-lg">
      <p className="text-sm">Não deu para falar com o servidor. {pending === 1 ? "1 alteração ainda não foi salva" : `${pending} alterações ainda não foram salvas`}.</p>
      <div className="flex gap-2">
        <button type="button" onClick={() => saves.retry()} className="min-h-11 flex-1 rounded-full bg-background text-sm font-semibold text-foreground">Tentar agora</button>
        <button type="button" onClick={() => saves.discard()} className="min-h-11 rounded-full px-3 text-sm font-medium">Descartar</button>
      </div>
    </div>
  );
}

/** A screen the browser already has opens within this; past it, the outline of the next one covers the wait. */
const PATIENCE = 80;

/**
 * The router keeps the old screen still until the server answers. This shows the outline of the next
 * one meanwhile, for links and for the back button. It replaces loading.tsx: React holds each of those
 * for at least 300 ms, so the screens would react sooner but arrive later.
 */
export function NextOutline() {
  const pathname = usePathname();
  const [target, setTarget] = useState<{ from: string; to: string } | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const leave = (to: string) => {
      clearTimeout(timer);
      if (to !== pathname) timer = setTimeout(() => setTarget({ from: pathname, to }), PATIENCE);
    };
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target || link.hasAttribute("download")) return;
      if (link.origin === location.origin && !/^\/(api|auth)\//.test(link.pathname)) leave(link.pathname);
    };
    const onBack = () => leave(location.pathname);
    document.addEventListener("click", onClick);
    window.addEventListener("popstate", onBack);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("click", onClick);
      window.removeEventListener("popstate", onBack);
      setTarget(null);
    };
  }, [pathname]);
  useEffect(() => {
    if (!target) return;
    const timer = setTimeout(() => setTarget(null), 15_000);
    return () => clearTimeout(timer);
  }, [target]);
  return target?.from === pathname ? <Passage kind={routeKind(target.to)} /> : null;
}

/** True once the app has been quiet for a moment: time to bring the next likely screens ahead of the tap. */
export function useQuiet(after = 1500) {
  const pathname = usePathname();
  const { pending, saved, confirmed } = useSaves();
  const busy = pending > 0 || saved > confirmed;
  const [quietAt, setQuietAt] = useState("");
  useEffect(() => {
    if (busy) return;
    const timer = setTimeout(() => setQuietAt(pathname), after);
    return () => {
      clearTimeout(timer);
      setQuietAt("");
    };
  }, [busy, pathname, after]);
  return !busy && quietAt === pathname;
}
