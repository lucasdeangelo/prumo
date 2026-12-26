"use client";

// Arranging a list (checklist, guests): hold a row and it comes loose to be dragged, while every row
// gets its handle and its delete button, as on iOS. The rows themselves are drawn by the server.
import { Minus } from "lucide-react";
import * as React from "react";
import { flushSync } from "react-dom";

import { deleteGuestAction, deleteItemAction, reorderGuestsAction, reorderItemsAction } from "@/app/(app)/plans/actions";
import { useSaves, type TapAction } from "@/components/app/tap";
import { IN_PLACE, saves } from "@/lib/domain/saves";
import { cn } from "@/lib/utils";

/** How long to hold, and how far the finger may slip before it counts as scrolling. */
const HOLD = 400;
const SLIP = 8;
const SETTLE = 180;
/** Near these edges of the window (the bottom one holds the bars) the page follows the drag. */
const EDGE = { top: 90, bottom: 180, step: 9 };

const LISTS = {
  items: {
    label: "Organizar checklist",
    remove: deleteItemAction,
    reorder: reorderItemsAction,
    question: (title: string) => `Apagar “${title}” com as parcelas, os links e os arquivos?`,
  },
  guests: {
    label: "Organizar convidados",
    remove: deleteGuestAction,
    reorder: reorderGuestsAction,
    question: (title: string) => `Apagar “${title}” da lista de convidados?`,
  },
};
type ListKind = keyof typeof LISTS;

export type ArrangeRow = {
  id: string;
  title: string;
  /** A row moves only among neighbours of the same zone (what is still to do, or what is done). */
  zone: string;
  node: React.ReactNode;
};

type Asking = { id: string; title: string } | null;
type Arrange = {
  of: ListKind;
  planningId: string;
  on: boolean;
  start: () => void;
  /** The row whose delete button was tapped, waiting for the second tap. */
  asking: Asking;
  ask: (row: Asking) => void;
  remove: (id: string) => void;
  gone: (id: string) => boolean;
};
const ArrangeContext = React.createContext<Arrange | null>(null);

/** Same queue as the one-tap controls: shows now, saves in order, one refresh at the end. */
function queue(action: TapAction, fields: Array<[string, string]>): number {
  const form = new FormData();
  for (const [name, value] of fields) form.append(name, value);
  form.set(IN_PLACE, "1");
  return saves.add(() => action(form));
}

/** Around the lists of the same kind on the screen (the groups of the checklist): they are arranged together. */
export function ArrangeArea({ of, planningId, children }: { of: ListKind; planningId: string; children: React.ReactNode }) {
  const { confirmed } = useSaves();
  const [on, setOn] = React.useState(false);
  const [asking, ask] = React.useState<Asking>(null);
  const [removed, setRemoved] = React.useState<Record<string, number>>({});

  const turn = (next: boolean) => {
    setOn(next);
    ask(null);
  };

  React.useEffect(() => {
    if (!on) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOn(false);
      ask(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [on]);

  const value: Arrange = {
    of,
    planningId,
    on,
    start: () => turn(true),
    asking,
    ask,
    remove: (id) => {
      const ticket = queue(LISTS[of].remove, [["id", id], ["planning", planningId]]);
      setRemoved((all) => ({ ...all, [id]: ticket }));
      ask(null);
    },
    // Until the screen has the server's version; if the save is given up, the row comes back.
    gone: (id) => (removed[id] ?? 0) > confirmed,
  };

  return (
    <ArrangeContext.Provider value={value}>
      <div data-arranging={on ? "" : undefined} className="group/arrange">
        {/* Holding is a gesture of the finger or the mouse; this is the way in from the keyboard. */}
        {on ? null : <button type="button" onClick={value.start} className="sr-only focus:not-sr-only focus:mb-2 focus:min-h-11 focus:text-sm focus:font-medium focus:text-primary">{LISTS[of].label}</button>}
        {children}
      </div>
      {on ? (
        <div className="fixed inset-x-5 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 mx-auto flex min-h-14 max-w-[40rem] items-center justify-between gap-3 rounded-[28px] bg-foreground py-1.5 pl-5 pr-1.5 text-background shadow-[0_8px_24px_rgba(18,21,18,0.18)]">
          <p role="status" className="min-w-0 text-[13px] leading-snug">{asking ? LISTS[of].question(asking.title) : "Arraste para mudar a ordem"}</p>
          <button type="button" onClick={() => turn(false)} className="min-h-11 shrink-0 rounded-full bg-background px-5 text-sm font-semibold text-foreground">Concluir</button>
        </div>
      ) : null}
    </ArrangeContext.Provider>
  );
}

type Gesture = {
  id: string;
  row: HTMLElement;
  pointerId: number;
  startX: number;
  startY: number;
  y: number;
  timer: ReturnType<typeof setTimeout> | undefined;
  frame: number;
  /** Set once the row came loose. `tops` are in the page, not in the window. */
  box: { ids: string[]; zones: string[]; tops: number[]; heights: number[]; from: number; first: number; last: number; grab: number } | null;
};
type Drag = { id: string; from: number; to: number; dy: number; height: number; settling: boolean };

function move(ids: string[], from: number, to: number) {
  const next = ids.filter((_, i) => i !== from);
  next.splice(to, 0, ids[from]);
  return next;
}
const sum = (values: number[]) => values.reduce((total, v) => total + v, 0);

export function ArrangeList({ rows, className }: { rows: ArrangeRow[]; className?: string }) {
  const arrange = React.useContext(ArrangeContext)!;
  const { confirmed } = useSaves();
  const list = React.useRef<HTMLUListElement>(null);
  const gesture = React.useRef<Gesture | null>(null);
  const settle = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  const touch = React.useRef(false);
  const [drag, setDrag] = React.useState<Drag | null>(null);
  const [order, setOrder] = React.useState<{ ids: string[]; ticket: number } | null>(null);

  // The new order stands until the screen has the server's version.
  const local = order && order.ticket > confirmed ? order.ids : null;
  const shown = rows.filter((r) => !arrange.gone(r.id));
  if (local) {
    const at = (id: string) => (local.includes(id) ? local.indexOf(id) : local.length);
    shown.sort((a, b) => at(a.id) - at(b.id));
  }

  React.useEffect(() => {
    const element = list.current!;
    // React listens to touches passively; holding the page still during a drag needs this one, and
    // it has to be there before the finger lands. Cancelling the end avoids a click on the link.
    const hold = (event: TouchEvent) => {
      if (gesture.current?.box && event.cancelable) event.preventDefault();
    };
    element.addEventListener("touchmove", hold, { passive: false });
    element.addEventListener("touchend", hold, { passive: false });
    return () => {
      element.removeEventListener("touchmove", hold);
      element.removeEventListener("touchend", hold);
      clearTimeout(gesture.current?.timer);
      cancelAnimationFrame(gesture.current?.frame ?? 0);
      gesture.current = null;
      clearTimeout(settle.current);
    };
  }, []);

  function save(ids: string[], zones: string[], from: number, to: number) {
    const next = move(ids, from, to);
    // Only the zone goes: the others keep their places.
    const zone = new Set(ids.filter((_, i) => zones[i] === zones[from]));
    const named = next.filter((id) => zone.has(id)).map((id): [string, string] => ["id", id]);
    setOrder({ ids: next, ticket: queue(LISTS[arrange.of].reorder, [["planning", arrange.planningId], ...named]) });
  }

  function measure(id: string) {
    const elements = [...list.current!.children] as HTMLElement[];
    const ids = elements.map((e) => e.dataset.id!);
    const zones = elements.map((e) => e.dataset.zone!);
    const from = ids.indexOf(id);
    return { elements, where: { ids, zones, from, first: zones.indexOf(zones[from]), last: zones.lastIndexOf(zones[from]) } };
  }

  /** The row comes loose under the finger. */
  function loosen() {
    const g = gesture.current;
    if (!g) return;
    const top = g.row.getBoundingClientRect().top;
    const grab = g.y - top;
    // The rows change when arranging starts, so they are measured only after that. If the ones above
    // got taller or shorter, the page follows, or the row would leave the finger.
    flushSync(arrange.start);
    window.scrollBy(0, g.row.getBoundingClientRect().top - top);
    const { elements, where } = measure(g.id);
    if (where.from < 0) return drop();
    try {
      g.row.setPointerCapture(g.pointerId);
    } catch {
      return drop(); // The finger left at this very moment.
    }
    const boxes = elements.map((e) => e.getBoundingClientRect());
    g.box = { ...where, tops: boxes.map((b) => b.top + window.scrollY), heights: boxes.map((b) => b.height), grab };
    navigator.vibrate?.(12);
    place();
    const follow = () => {
      if (gesture.current !== g) return;
      const step = g.y < EDGE.top ? -EDGE.step : g.y > window.innerHeight - EDGE.bottom ? EDGE.step : 0;
      if (step && Math.abs(g.y - g.startY) > SLIP) {
        const { highest, lowest } = place();
        if (step < 0 ? !highest : !lowest) window.scrollBy(0, step);
      }
      g.frame = requestAnimationFrame(follow);
    };
    g.frame = requestAnimationFrame(follow);
  }

  /** Puts the loose row where the finger is and finds its new place. */
  function place() {
    const g = gesture.current!;
    const { tops, heights, from, first, last, grab } = g.box!;
    const min = tops[first] - tops[from];
    const max = tops[last] + heights[last] - tops[from] - heights[from];
    const dy = Math.min(max, Math.max(min, g.y + window.scrollY - grab - tops[from]));
    const top = tops[from] + dy;
    let to = from;
    while (to < last && top + heights[from] > tops[to + 1] + heights[to + 1] / 2) to += 1;
    if (to === from) while (to > first && top < tops[to - 1] + heights[to - 1] / 2) to -= 1;
    setDrag({ id: g.id, from, to, dy, height: heights[from], settling: false });
    return { to, highest: dy <= min, lowest: dy >= max };
  }

  function drop() {
    const g = gesture.current;
    if (!g) return;
    clearTimeout(g.timer);
    cancelAnimationFrame(g.frame);
    if (g.box) {
      const { ids, zones, heights, from } = g.box;
      const { to } = place();
      const dy = to > from ? sum(heights.slice(from + 1, to + 1)) : -sum(heights.slice(to, from));
      setDrag({ id: g.id, from, to, dy, height: heights[from], settling: true });
      settle.current = setTimeout(() => {
        setDrag(null);
        if (to !== from) save(ids, zones, from, to);
      }, SETTLE);
    }
    gesture.current = null;
  }

  function onPointerDown(event: React.PointerEvent<HTMLLIElement>, id: string) {
    touch.current = event.pointerType !== "mouse";
    const target = event.target as Element;
    if (gesture.current || drag || !event.isPrimary || event.button !== 0 || target.closest("[data-still]")) return;
    gesture.current = { id, row: event.currentTarget, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, y: event.clientY, timer: undefined, frame: 0, box: null };
    if (target.closest("[data-handle]")) loosen();
    else gesture.current.timer = setTimeout(loosen, HOLD);
  }

  function onPointerMove(event: React.PointerEvent) {
    const g = gesture.current;
    if (!g || event.pointerId !== g.pointerId) return;
    g.y = event.clientY;
    if (g.box) place();
    else if (Math.hypot(event.clientX - g.startX, event.clientY - g.startY) > SLIP) drop();
  }

  function onHandleKey(event: React.KeyboardEvent<HTMLButtonElement>, id: string) {
    const step = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
    if (!step || drag) return;
    event.preventDefault();
    const { ids, zones, from, first, last } = measure(id).where;
    if (from < 0 || from + step < first || from + step > last) return;
    const handle = event.currentTarget;
    save(ids, zones, from, from + step);
    // Moving the row in the page may take the focus away from it.
    requestAnimationFrame(() => handle.focus());
  }

  /** The others make room for the loose row. */
  function shift(index: number) {
    if (!drag) return 0;
    if (index > drag.from && index <= drag.to) return -drag.height;
    if (index < drag.from && index >= drag.to) return drag.height;
    return 0;
  }

  return (
    <ul
      ref={list}
      className={className}
      // Holding a link opens the browser's own menu on Android; the right button of a mouse still does.
      onContextMenu={(event) => { if (touch.current) event.preventDefault(); }}
      onDragStart={(event) => event.preventDefault()}
    >
      {shown.map((row, index) => {
        const loose = drag?.id === row.id;
        const asking = arrange.asking?.id === row.id;
        return (
          <li
            key={row.id}
            data-id={row.id}
            data-zone={row.zone}
            onPointerDown={(event) => onPointerDown(event, row.id)}
            onPointerMove={onPointerMove}
            onPointerUp={drop}
            onPointerCancel={drop}
            onPointerLeave={() => { if (!gesture.current?.box) drop(); }}
            style={drag ? { transform: `translateY(${loose ? drag.dy : shift(index)}px)${loose && !drag.settling ? " scale(1.02)" : ""}` } : undefined}
            className={cn(
              "group/row relative flex select-none items-center bg-card [-webkit-touch-callout:none]",
              drag && (!loose || drag.settling) && "transition-transform duration-[180ms] motion-reduce:transition-none",
              loose && "z-10 rounded-[12px] shadow-[0_8px_24px_rgba(18,21,18,0.18)]",
            )}
          >
            {arrange.on ? (
              <button type="button" data-still="" aria-label={`Apagar ${row.title}`} aria-expanded={asking} onClick={() => arrange.ask(asking ? null : { id: row.id, title: row.title })} className="ml-1.5 flex size-11 shrink-0 items-center justify-center">
                <span className="flex size-6 items-center justify-center rounded-full bg-danger text-white"><Minus aria-hidden="true" className="size-4" strokeWidth={2.6} /></span>
              </button>
            ) : null}
            <div inert={arrange.on} className={cn("min-w-0 flex-1 py-3", arrange.on ? "pl-1" : "px-4")}>{row.node}</div>
            {arrange.on && asking ? (
              <button type="button" data-still="" onClick={() => arrange.remove(row.id)} className="mx-2.5 min-h-11 shrink-0 rounded-full bg-danger px-4 text-sm font-semibold text-white">Apagar</button>
            ) : arrange.on ? (
              <button type="button" data-handle="" aria-label={`Mover ${row.title}, ${index + 1} de ${shown.length}. Use as setas para cima e para baixo.`} onKeyDown={(event) => onHandleKey(event, row.id)} className="mr-1.5 flex size-11 shrink-0 cursor-grab touch-none items-center justify-center text-muted-foreground">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden="true" className="size-5"><path d="M4 8h16M4 12h16M4 16h16" /></svg>
              </button>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
