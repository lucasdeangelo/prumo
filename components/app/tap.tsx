"use client";

// One-tap controls: the result shows on the tap, the save goes through the queue (lib/domain/saves.ts)
// and the screen refreshes once at the end. Before the page finishes loading they post like any form.
import * as React from "react";

import { Button } from "@/components/ui/button";
import { IN_PLACE, NO_SAVES, saves } from "@/lib/domain/saves";
import { cn } from "@/lib/utils";

export type TapAction = (formData: FormData) => Promise<unknown>;

export const useSaves = () => React.useSyncExternalStore(saves.subscribe, saves.get, () => NO_SAVES);

const Tapped = React.createContext<FormData | null>(null);

/** What was tapped in this form and is not on the screen yet, or `value` as the server drew it. */
function useTapped(name: string, value: string): string {
  const tapped = React.useContext(Tapped)?.get(name);
  return typeof tapped === "string" ? tapped : value;
}

/**
 * Form of a one-tap action. `fields` go as hidden inputs. `gone`: the row around it (the <li>, or the
 * closest [data-row]) disappears on the tap; if the save is given up, it comes back.
 */
export function TapForm({ action, fields, gone, children, ...props }: { action: TapAction; fields?: Record<string, string>; gone?: boolean } & Omit<React.ComponentProps<"form">, "action" | "onSubmit">) {
  const { confirmed } = useSaves();
  const [tap, setTap] = React.useState<{ data: FormData; ticket: number } | null>(null);
  const data = tap && tap.ticket > confirmed ? tap.data : null;

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
    form.set(IN_PLACE, "1");
    setTap({ data: form, ticket: saves.add(() => action(form)) });
  }

  return (
    <form action={action as (formData: FormData) => Promise<void>} onSubmit={onSubmit} data-gone={gone && data ? "" : undefined} {...props}>
      {Object.entries(fields ?? {}).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      <Tapped.Provider value={data}>{children}</Tapped.Provider>
    </form>
  );
}

/** One of the choices of a TapForm: the tapped one takes the `on` look at once. `clears`: tapping it again undoes the choice. */
export function TapOption({ name, value, current, on, off, clears, className, children, ...props }: { name: string; value: string; current: string; on: string; off: string; clears?: boolean } & Omit<React.ComponentProps<"button">, "name" | "value">) {
  const active = useTapped(name, current) === value;
  return (
    <button type="submit" name={name} value={clears && active ? "" : value} aria-pressed={active} className={cn(className, active ? on : off)} {...props}>
      {children}
    </button>
  );
}

/** Shows `then` while `value` is the choice of this form (already counting the tap), `otherwise` if not. */
export function TapWhen({ name, value, current, then, otherwise = null }: { name: string; value: string; current: string; then: React.ReactNode; otherwise?: React.ReactNode }) {
  return useTapped(name, current) === value ? then : otherwise;
}

type OnOff = {
  /** Field that carries the new value, and what it holds for [off, on]. */
  name: string;
  values?: readonly [string, string];
  on: boolean;
};
const ZERO_ONE = ["0", "1"] as const;

function useOnOff({ name, values = ZERO_ONE, on }: OnOff) {
  const now = useTapped(name, values[on ? 1 : 0]) === values[1];
  return { now, next: values[now ? 0 : 1] };
}

/**
 * Checkbox that saves on tap: 24px box, 44px target. The rest of the row follows it with
 * group-has-[[data-check][aria-pressed=true]]/row:….
 */
export function TapCheck({ action, fields, className, ...box }: OnOff & { action: TapAction; fields: Record<string, string>; labels: readonly [string, string]; className?: string }) {
  return <TapForm action={action} fields={fields} className={className}><CheckBox {...box} /></TapForm>;
}

function CheckBox({ labels, ...onOff }: OnOff & { labels: readonly [string, string] }) {
  const { now, next } = useOnOff(onOff);
  return (
    <button type="submit" name={onOff.name} value={next} data-check="" aria-pressed={now} aria-label={labels[now ? 1 : 0]} className="group/check flex size-11 items-center justify-center">
      <span className={cn("flex size-6 items-center justify-center rounded-[7px] border-[1.5px]", now ? "border-primary bg-primary text-primary-foreground" : "border-[#c9ccc6] bg-card group-hover/check:border-primary")}>
        {now ? (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-4"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
        ) : null}
      </span>
    </button>
  );
}

type SwitchLook = { title?: string; hint?: string; label?: readonly [string, string]; className?: string };

/** Switch at the end of its own row; without a title, only the switch (then `label` names it). */
export function TapSwitch({ action, fields, ...row }: OnOff & SwitchLook & { action: TapAction; fields: Record<string, string> }) {
  return <TapForm action={action} fields={fields}><SwitchRow {...row} /></TapForm>;
}

function SwitchRow({ title, hint, label, className, ...onOff }: OnOff & SwitchLook) {
  const { now, next } = useOnOff(onOff);
  return (
    <button type="submit" name={onOff.name} value={next} aria-label={label?.[now ? 1 : 0]} className={cn("flex items-center justify-between gap-3 text-left", title && "w-full", className)}>
      {title ? (
        <span>
          <span className="block text-[15px] font-medium">{title}</span>
          {hint ? <span className="block text-[13px] text-muted-foreground">{hint}</span> : null}
        </span>
      ) : null}
      <span aria-hidden="true" className={cn("flex h-6 w-10 shrink-0 items-center rounded-full p-0.5", now ? "justify-end bg-primary" : "justify-start bg-[#cdd0ca]")}>
        <span className="size-5 rounded-full bg-white" />
      </span>
      {label ? null : <span className="sr-only">{now ? "Ligado" : "Desligado"}</span>}
    </button>
  );
}

/** One tap and it is gone: for rows that take a few seconds to add again. */
export function TapRemove({ action, id, label, className }: { action: TapAction; id: string; label: string; className?: string }) {
  return (
    <TapForm action={action} fields={{ id }} gone className="shrink-0">
      <button type="submit" aria-label={label} className={cn("flex size-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground", className)}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden="true" className="size-4"><path d="M18 6L6 18M6 6l12 12" /></svg>
      </button>
    </TapForm>
  );
}

/** Button of a TapForm that says something once: after the tap it already reads `busy`. */
export function TapButton({ busy, children, ...props }: { busy: React.ReactNode } & Omit<React.ComponentProps<typeof Button>, "type">) {
  const tapped = React.useContext(Tapped) !== null;
  return <Button type="submit" disabled={tapped} {...props}>{tapped ? busy : children}</Button>;
}

/** Button that goes around its choices, one per tap. `label` says what it is now and what the tap does. */
export function TapCycle({ name, current, choices, className }: { name: string; current: string; choices: Array<{ value: string; label: string; look: React.ReactNode }>; className?: string }) {
  const value = useTapped(name, current);
  const at = choices.findIndex((choice) => choice.value === value);
  const now = choices[at];
  return (
    <button type="submit" name={name} value={choices[(at + 1) % choices.length].value} aria-label={now.label} className={cn("flex size-11 items-center justify-center", className)}>
      {now.look}
    </button>
  );
}
