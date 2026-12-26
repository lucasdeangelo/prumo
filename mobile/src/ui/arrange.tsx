// Arranging a list (checklist, guests), the web's components/app/arrange.tsx: hold a row and it comes
// loose to be dragged, while every row gets its handle and its delete button, as on iOS.
//
// While arranging, the rows are placed by hand (absolute, each at its own `y`) with the height they had,
// so changing places is only moving them: nothing on the screen jumps when the order is saved.
import * as Haptics from "expo-haptics";
import { useIsFocused } from "expo-router";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Animated, BackHandler, Dimensions, Pressable, StyleSheet, View, type GestureResponderEvent, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Path } from "react-native-svg";

import { useTaps } from "@/lib/query";

import { setArrangeBar } from "./arrange-bar";
import { Txt } from "./kit";
import { ScrollerContext } from "./screen";
import { colors, radius } from "./theme";

/** How long to hold, and how far the finger may slip before it counts as scrolling. */
const HOLD = 400;
const SLIP = 8;
const SETTLE = 180;
/** Near these edges of the window (the bottom one holds the bars) the page follows the drag. */
const EDGE = { top: 110, bottom: 200, step: 9 };
/** Until a row has been measured. */
const GUESS = 64;

const LISTS = {
  items: { remove: "deletePlanItem", reorder: "reorderPlanItems", question: (title: string) => `Apagar “${title}” com as parcelas, os links e os arquivos?` },
  guests: { remove: "deleteGuest", reorder: "reorderGuests", question: (title: string) => `Apagar “${title}” da lista de convidados?` },
} as const;
type ListKind = keyof typeof LISTS;

export type ArrangeRow = {
  id: string;
  title: string;
  /** A row moves only among neighbours of the same zone (what is still to do, or what is done). */
  zone: string;
  /** Same tree in both modes: only styles may change, or the touch that started the drag would be lost. */
  render: (arranging: boolean) => React.ReactNode;
};

type Asking = { id: string; title: string } | null;
type Arrange = {
  of: ListKind;
  planningId: string;
  on: boolean;
  start: () => void;
  /** Each list notes where its rows are just before arranging starts. */
  register: (snapshot: () => void) => () => void;
  asking: Asking;
  ask: (row: Asking) => void;
  remove: (id: string) => void;
  gone: (id: string) => boolean;
  /** From the moment a row comes loose until just after the finger leaves. */
  hold: (on: boolean) => void;
  held: () => boolean;
};
const ArrangeContext = createContext<Arrange | null>(null);

/** onPress of something inside a row: letting go of a held row is not a tap on what is under the finger. */
export function useRowTap() {
  const arrange = useContext(ArrangeContext);
  return (run: () => void) => () => {
    if (!arrange?.held()) run();
  };
}

/** Around the lists of the same kind on the screen (the groups of the checklist): they are arranged together. */
export function ArrangeArea({ of, planningId, children }: { of: ListKind; planningId: string; children: React.ReactNode }) {
  const focused = useIsFocused();
  const [on, setOn] = useState(false);
  const [asking, ask] = useState<Asking>(null);
  const removal = useTaps(LISTS[of].remove);
  const held = useRef(false);
  const lists = useRef(new Set<() => void>());
  const active = on && focused;
  const hold = useCallback((next: boolean) => {
    held.current = next;
  }, []);
  const isHeld = useCallback(() => held.current, []);

  const finish = useCallback(() => {
    setOn(false);
    ask(null);
  }, []);
  const start = useCallback(() => {
    lists.current.forEach((snapshot) => snapshot());
    setOn(true);
    ask(null);
  }, []);
  const register = useCallback((snapshot: () => void) => {
    lists.current.add(snapshot);
    return () => {
      lists.current.delete(snapshot);
    };
  }, []);

  useEffect(() => {
    if (!active) return;
    setArrangeBar({ message: asking ? LISTS[of].question(asking.title) : "Arraste para mudar a ordem", finish });
  }, [active, asking, of, finish]);
  useEffect(() => {
    if (!active) return;
    // The phone's back button leaves this mode first. Leaving the screen ends it too.
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      finish();
      return true;
    });
    return () => {
      back.remove();
      setArrangeBar(null);
      finish();
    };
  }, [active, finish]);

  const value: Arrange = {
    of,
    planningId,
    on: active,
    start,
    register,
    asking,
    ask,
    remove: (id) => {
      removal.tap(id, "gone", { id, planning: planningId });
      ask(null);
    },
    gone: (id) => removal.tapped(id) === "gone",
    hold,
    held: isHeld,
  };
  return <ArrangeContext.Provider value={value}>{children}</ArrangeContext.Provider>;
}

type Gesture = {
  id: string;
  startX: number;
  startY: number;
  y: number;
  timer: ReturnType<typeof setTimeout> | undefined;
  frame: number;
  /** Set once the row came loose. */
  box: { ids: string[]; tops: number[]; heights: number[]; zones: string[]; from: number; to: number; first: number; last: number; scrolled: number } | null;
};

function move(ids: string[], from: number, to: number) {
  const next = ids.filter((_, i) => i !== from);
  next.splice(to, 0, ids[from]);
  return next;
}

export function ArrangeList({ rows, style }: { rows: ArrangeRow[]; style?: StyleProp<ViewStyle> }) {
  const arrange = useContext(ArrangeContext)!;
  const scroller = useContext(ScrollerContext);
  const reorder = useTaps(LISTS[arrange.of].reorder);
  const measured = useRef<Record<string, number>>({});
  const places = useRef(new Map<string, Animated.Value>());
  const gesture = useRef<Gesture | null>(null);
  const still = useRef(false);
  const atOnce = useRef(false);
  const [heights, setHeights] = useState<Record<string, number>>({});
  const [drag, setDrag] = useState<{ id: string; ids: string[] } | null>(null);

  // The new order stands until the screen has the server's version.
  const local = reorder.tapped("order")?.split(",");
  const place = (id: string) => {
    const at = local?.indexOf(id) ?? -1;
    return at < 0 ? rows.length : at;
  };
  const kept = rows.filter((r) => !arrange.gone(r.id));
  const shown = local ? [...kept].sort((a, b) => place(a.id) - place(b.id)) : kept;
  const heightOf = (id: string) => heights[id] ?? GUESS;

  // Where each row stands now, with the loose one already in its new place.
  const order = drag ? drag.ids.filter((id) => kept.some((r) => r.id === id)) : shown.map((r) => r.id);
  const tops: Record<string, number> = {};
  let total = 0;
  for (const id of order) {
    tops[id] = total;
    total += heightOf(id);
  }

  const { register } = arrange;
  const now = shown.map((r) => r.id).join(",");
  useEffect(
    () =>
      register(() => {
        let top = 0;
        for (const id of now ? now.split(",") : []) {
          places.current.get(id)?.setValue(top);
          top += measured.current[id] ?? GUESS;
        }
        setHeights({ ...measured.current });
      }),
    [register, now],
  );

  useEffect(
    () => () => {
      clearTimeout(gesture.current?.timer);
      cancelAnimationFrame(gesture.current?.frame ?? 0);
      gesture.current = null;
    },
    [],
  );

  function loosen() {
    const g = gesture.current;
    if (!g) return;
    if (!arrange.on) arrange.start();
    else arrange.ask(null);
    const ids = shown.map((r) => r.id);
    const zones = shown.map((r) => r.zone);
    const from = ids.indexOf(g.id);
    if (from < 0) return drop();
    const sizes = ids.map((id) => measured.current[id] ?? GUESS);
    let top = 0;
    const starts = sizes.map((height) => {
      const at = top;
      top += height;
      return at;
    });
    g.box = { ids, zones, heights: sizes, tops: starts, from, to: from, first: zones.indexOf(zones[from]), last: zones.lastIndexOf(zones[from]), scrolled: 0 };
    arrange.hold(true);
    scroller?.hold(true);
    setDrag({ id: g.id, ids });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    const follow = () => {
      if (gesture.current !== g || !g.box) return;
      const window = Dimensions.get("window").height;
      const step = g.y < EDGE.top ? -EDGE.step : g.y > window - EDGE.bottom ? EDGE.step : 0;
      if (step && Math.abs(g.y - g.startY) > SLIP) {
        const { highest, lowest } = follows();
        if (step < 0 ? !highest : !lowest) {
          g.box.scrolled += scroller?.by(step) ?? 0;
          follows();
        }
      }
      g.frame = requestAnimationFrame(follow);
    };
    g.frame = requestAnimationFrame(follow);
  }

  /** Puts the loose row where the finger is and finds its new place. */
  function follows() {
    const g = gesture.current!;
    const box = g.box!;
    const { ids, tops: at, heights: size, from, first, last } = box;
    const min = at[first];
    const max = at[last] + size[last] - size[from];
    const top = Math.min(max, Math.max(min, at[from] + g.y - g.startY + box.scrolled));
    places.current.get(g.id)?.setValue(top);
    let to = from;
    while (to < last && top + size[from] > at[to + 1] + size[to + 1] / 2) to += 1;
    if (to === from) while (to > first && top < at[to - 1] + size[to - 1] / 2) to -= 1;
    if (to !== box.to) {
      box.to = to;
      setDrag({ id: g.id, ids: move(ids, from, to) });
    }
    return { highest: top <= min, lowest: top >= max };
  }

  function drop() {
    const g = gesture.current;
    if (!g) return;
    clearTimeout(g.timer);
    cancelAnimationFrame(g.frame);
    gesture.current = null;
    if (!g.box) return;
    const { ids, zones, from, to } = g.box;
    setDrag(null);
    if (to !== from) {
      const next = move(ids, from, to);
      // Only the zone goes: the others keep their places.
      const zone = new Set(ids.filter((_, i) => zones[i] === zones[from]));
      reorder.tap("order", next.join(","), { planning: arrange.planningId, id: next.filter((id) => zone.has(id)) });
    }
    scroller?.hold(false);
    setTimeout(() => arrange.hold(false), 120);
  }

  function onTouchStart(event: GestureResponderEvent, id: string) {
    const { pageX, pageY, touches } = event.nativeEvent;
    const [skip, now] = [still.current, atOnce.current];
    still.current = false;
    atOnce.current = false;
    if (skip || gesture.current || touches.length > 1) return;
    gesture.current = { id, startX: pageX, startY: pageY, y: pageY, timer: undefined, frame: 0, box: null };
    if (now) loosen();
    else gesture.current.timer = setTimeout(loosen, HOLD);
  }

  function onTouchMove(event: GestureResponderEvent) {
    const g = gesture.current;
    if (!g) return;
    const { pageX, pageY } = event.nativeEvent;
    g.y = pageY;
    if (g.box) follows();
    else if (Math.hypot(pageX - g.startX, pageY - g.startY) > SLIP) drop();
  }

  return (
    <View style={[style, arrange.on && { height: total }]}>
      {shown.map((row) => (
        <Row
          key={row.id}
          row={row}
          on={arrange.on}
          first={order[0] === row.id}
          top={tops[row.id] ?? 0}
          height={heights[row.id]}
          loose={drag?.id === row.id}
          asking={arrange.asking?.id === row.id}
          places={places}
          onHeight={(height) => {
            measured.current[row.id] = height;
            // A row that arrived in the middle of it.
            if (arrange.on && heights[row.id] === undefined) setHeights((all) => ({ ...all, [row.id]: height }));
          }}
          onTouchStart={(event) => onTouchStart(event, row.id)}
          onTouchMove={onTouchMove}
          onTouchEnd={drop}
          dragging={() => Boolean(gesture.current?.box)}
          onStill={() => { still.current = true; }}
          onHandle={() => { atOnce.current = true; }}
          onAsk={() => arrange.ask(arrange.asking?.id === row.id ? null : { id: row.id, title: row.title })}
          onRemove={() => arrange.remove(row.id)}
        />
      ))}
    </View>
  );
}

type RowProps = {
  row: ArrangeRow;
  on: boolean;
  first: boolean;
  top: number;
  height: number | undefined;
  loose: boolean;
  asking: boolean;
  places: React.RefObject<Map<string, Animated.Value>>;
  onHeight: (height: number) => void;
  onTouchStart: (event: GestureResponderEvent) => void;
  onTouchMove: (event: GestureResponderEvent) => void;
  onTouchEnd: () => void;
  dragging: () => boolean;
  onStill: () => void;
  onHandle: () => void;
  onAsk: () => void;
  onRemove: () => void;
};

function Row({ row, on, first, top, height, loose, asking, places, onHeight, onTouchStart, onTouchMove, onTouchEnd, dragging, onStill, onHandle, onAsk, onRemove }: RowProps) {
  const [y] = useState(() => new Animated.Value(top));
  const placed = useMemo(() => ({ position: "absolute" as const, left: 0, right: 0, top: 0, transform: [{ translateY: y }] }), [y]);

  useEffect(() => {
    const all = places.current;
    all.set(row.id, y);
    return () => {
      all.delete(row.id);
    };
  }, [places, row.id, y]);

  // The loose row follows the finger; the others make room, and it settles in its place when dropped.
  useEffect(() => {
    if (!on || loose) return;
    const settle = Animated.timing(y, { toValue: top, duration: SETTLE, useNativeDriver: false });
    settle.start();
    return () => settle.stop();
  }, [on, loose, top, y]);

  return (
    <Animated.View
      collapsable={false}
      onLayout={(event) => onHeight(event.nativeEvent.layout.height)}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchEnd}
      // Once loose, the gesture is ours: the list under it does not scroll and the link does not open.
      onMoveShouldSetResponderCapture={dragging}
      onResponderGrant={() => true}
      onResponderTerminationRequest={() => false}
      style={[styles.row, { borderTopColor: first ? "transparent" : colors.border }, on && placed, on && height !== undefined && { height }, loose && styles.loose]}
    >
      <View collapsable={false} pointerEvents={on ? "none" : "auto"} style={on && styles.inner}>{row.render(on)}</View>
      {on ? (
        <View onTouchStart={onStill} style={styles.left}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Apagar ${row.title}`} accessibilityState={{ expanded: asking }} onPress={onAsk} style={styles.target}>
            <View style={styles.minus}><View style={styles.dash} /></View>
          </Pressable>
        </View>
      ) : null}
      {on && asking ? (
        <View onTouchStart={onStill} style={styles.confirm}>
          <Pressable accessibilityRole="button" onPress={onRemove} style={({ pressed }) => [styles.delete, pressed && { opacity: 0.8 }]}>
            <Txt size={14} weight="semibold" color="#ffffff">Apagar</Txt>
          </Pressable>
        </View>
      ) : on ? (
        <View accessible accessibilityLabel={`Arrastar ${row.title}`} onTouchStart={onHandle} style={[styles.target, styles.right]}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={colors.mutedForeground} strokeWidth={1.8} strokeLinecap="round"><Path d="M4 8h16M4 12h16M4 16h16" /></Svg>
        </View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { borderTopWidth: 1, backgroundColor: colors.card },
  loose: { zIndex: 10, elevation: 8, borderRadius: 12, shadowColor: "#121512", shadowOpacity: 0.18, shadowRadius: 12, shadowOffset: { width: 0, height: 8 } },
  inner: { flex: 1, justifyContent: "center", overflow: "hidden" },
  left: { position: "absolute", left: 6, top: 0, bottom: 0, justifyContent: "center" },
  right: { position: "absolute", right: 6, top: 0, bottom: 0, height: "100%" },
  target: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  minus: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.danger, alignItems: "center", justifyContent: "center" },
  dash: { width: 11, height: 2.6, borderRadius: 2, backgroundColor: "#ffffff" },
  confirm: { position: "absolute", right: 0, top: 0, bottom: 0, justifyContent: "center", paddingHorizontal: 10, backgroundColor: colors.card },
  delete: { minHeight: 44, borderRadius: radius.full, backgroundColor: colors.danger, paddingHorizontal: 16, justifyContent: "center" },
});
