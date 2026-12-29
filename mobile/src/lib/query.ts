import { createSaves, IN_PLACE } from "@domain/saves";
import { QueryClient, useQuery } from "@tanstack/react-query";
import { router, useIsFocused, usePathname } from "expo-router";
import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";

import { ApiError, callAction, fetchScreen, RedirectSignal, type ActionState, type Fields, type FreshScreen, type Space } from "./api";
import { useSession } from "./session";

/**
 * Screens show what is cached at once and refresh in the background. Writes mark every screen as old,
 * the same as the web's lib/changed.ts: the one in front updates now, the others when they come back.
 * Nothing is persisted to disk: financial data lives only in memory.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 30 * 60_000,
      retry: (count, error) => !(error instanceof ApiError && [401, 404].includes(error.status)) && !(error instanceof RedirectSignal) && count < 2,
      refetchOnWindowFocus: false,
    },
  },
});

const screenKey = (space: Space, path: string) => ["screen", space, path];

/** Follows a server redirect. Same screen: just update its params. Earlier screen: go back to it. */
export function follow(to: string, current: string) {
  const [pathname, query = ""] = to.split("?");
  if (pathname === current) {
    const params = Object.fromEntries(new URLSearchParams(query).entries());
    if (query) router.setParams(params);
    return;
  }
  router.dismissTo(to as never);
}

/** Path of the screen around, so an action can bring it back updated in the same answer. */
export const ScreenPath = createContext("");

export function useScreen<T>(path: string) {
  const { space } = useSession();
  const current = usePathname();
  // Screens behind this one keep what they show and only ask again when they come back to the front.
  const focused = useIsFocused();
  const query = useQuery({ queryKey: screenKey(space, path), queryFn: () => fetchScreen<T>(path, space), subscribed: focused });
  // Pages that need a partner (or a different space) send people elsewhere, like the web.
  const redirected = query.error instanceof RedirectSignal ? query.error.to : null;
  useEffect(() => {
    if (redirected) router.replace(redirected as never);
  }, [redirected, current]);
  return query;
}

export function prefetchScreen(path: string, space: Space) {
  return queryClient.prefetchQuery({ queryKey: screenKey(space, path), queryFn: () => fetchScreen(path, space) });
}

/** Everything is old; the screen in front asks again now. Rejects when it could not. */
export async function refreshAll() {
  await queryClient.invalidateQueries({ queryKey: ["screen"], refetchType: "none" });
  await queryClient.refetchQueries({ queryKey: ["screen"], type: "active" }, { throwOnError: true });
}

/** After an action: everything is old but the screen that came with its answer. */
async function refreshWith(space: Space, screen: FreshScreen | undefined) {
  if (!screen) return refreshAll().catch(() => {});
  const queryKey = screenKey(space, screen.path);
  await queryClient.cancelQueries({ queryKey, exact: true }); // an older answer on its way would undo this one
  await queryClient.invalidateQueries({ queryKey: ["screen"], refetchType: "none" });
  queryClient.setQueryData(queryKey, screen.data);
}

/**
 * A server action, like a web form: `run` sends the fields, `pending` drives the button label and
 * `state` holds { error } / { ok } for FormMessage. Redirects navigate like the web does.
 */
export function useAction<T = ActionState>(name: string, options: { onRedirect?: (to: string) => void } = {}) {
  const { space } = useSession();
  const current = usePathname();
  const screen = useContext(ScreenPath);
  const [pending, setPending] = useState(false);
  const [state, setState] = useState<T | undefined>();
  const busy = useRef(false);
  const onRedirect = options.onRedirect;

  const run = useCallback(
    async (fields?: Fields, args?: unknown[]): Promise<T | undefined> => {
      if (busy.current) return undefined;
      busy.current = true;
      setPending(true);
      try {
        const answer = await callAction<T>(name, { fields, args, screen }, space);
        await refreshWith(space, answer.screen);
        setState(answer.result);
        return answer.result;
      } catch (error) {
        if (error instanceof RedirectSignal) {
          setState(undefined);
          if (error.screen) await refreshWith(space, error.screen);
          else refreshAll().catch(() => {});
          if (onRedirect) onRedirect(error.to);
          else follow(error.to, current);
          return undefined;
        }
        const failure = { error: error instanceof Error ? error.message : "Algo deu errado. Tente novamente." } as T;
        setState(failure);
        return failure;
      } finally {
        busy.current = false;
        setPending(false);
      }
    },
    [name, space, current, screen, onRedirect],
  );

  return { run, pending, state, setState };
}

// ---------- One-tap controls: the web's components/app/tap.tsx ----------

/** Taps already on the screen that the server still has to record, in order. */
export const saves = createSaves();
export const useSaves = () => useSyncExternalStore(saves.subscribe, saves.get);

let settling = false;
/** The queue is empty: one refresh for everything that was tapped, and the server's version takes over. */
async function settle() {
  const { pending, saved, confirmed } = saves.get();
  if (settling || pending > 0 || saved <= confirmed) return;
  settling = true;
  // Without an answer the taps stay as they are and it asks again; a screen that is gone (404) is an answer.
  const done = await refreshAll().then(() => true, (error) => error instanceof ApiError && error.status > 0 && error.status < 500);
  settling = false;
  if (done) saves.confirm(saved);
  setTimeout(settle, done ? 0 : 4000);
}
let timer: ReturnType<typeof setTimeout> | undefined;
saves.subscribe(() => {
  clearTimeout(timer);
  timer = setTimeout(settle, 250);
});

/**
 * One-tap action over the rows of a screen: `tap(key, value, fields)` shows `value` at once and saves
 * behind; `tapped(key)` is that value until the server's data has it. Only for what can be sent twice
 * with the same result (set to X, delete).
 */
export function useTaps(name: string) {
  const { space } = useSession();
  const { confirmed } = useSaves();
  const [taps, setTaps] = useState<Record<string, { value: string; ticket: number }>>({});
  const tapped = (key: string): string | undefined => (taps[key]?.ticket > confirmed ? taps[key].value : undefined);
  const tap = (key: string, value: string, fields: Fields) => {
    const ticket = saves.add(async () => {
      try {
        await callAction(name, { fields: { ...fields, [IN_PLACE]: "1" } }, space);
      } catch (error) {
        // An older server still answers with where the web would go: it is saved all the same.
        if (!(error instanceof RedirectSignal)) throw error;
      }
    });
    setTaps((all) => ({ ...all, [key]: { value, ticket } }));
  };
  return { tapped, tap };
}

/**
 * Screens whose data path differs from their address, or that start something: never loaded ahead.
 * Inside a planning, most screens read the planning itself, already here; an item of a list, the list.
 */
const NOT_AHEAD = /\?|^\/(monthly|upcoming|connect|couple\/retro\/[^/]+\/talk|settings\/import\/(new|[^/]+\/columns)|purchases\/(link|lists\/new))$|^\/cards\/[^/]+\/|^\/purchases\/lists\/[^/]+\/items\/|^\/plans\/[^/]+\/(checklist|guests|photos|day|stops|items\/new|items\/[^/]+\/edit)/;

/** The finger is already on it: asks for the screen before the tap ends. A scroll that starts there does not. */
export function useAhead(href: string | undefined) {
  const { space } = useSession();
  const waiting = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  if (!href || NOT_AHEAD.test(href)) return undefined;
  return {
    onPressIn: () => {
      waiting.current = setTimeout(() => prefetchScreen(href.replace(/^\//, ""), space).catch(() => {}), 50);
    },
    onPressOut: () => clearTimeout(waiting.current),
  };
}
