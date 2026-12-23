"use client";

// Building blocks of the forms of Planejamentos.
import * as React from "react";

import type { FormState } from "@/app/(app)/plans/actions";
import { FormMessage } from "@/components/ui/form";
import { cn } from "@/lib/utils";

export type FormAction = (state: FormState, formData: FormData) => Promise<FormState>;

/**
 * Form over a server action that keeps what was typed when the answer is an error (React empties a
 * form after its action). `clearOnOk` empties it after a success, for the "add another" forms.
 */
export function ActionForm({ action, hidden, clearOnOk, className, children }: { action: FormAction; hidden?: Record<string, string | undefined>; clearOnOk?: boolean; className?: string; children: React.ReactNode }) {
  const [state, run] = React.useActionState<FormState, FormData>(action, undefined);
  const form = React.useRef<HTMLFormElement>(null);
  React.useEffect(() => {
    if (clearOnOk && state?.ok) form.current?.reset();
  }, [clearOnOk, state]);

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    React.startTransition(() => run(data));
  }

  return (
    <form ref={form} action={run} onSubmit={onSubmit} className={cn("grid gap-4", className)}>
      {Object.entries(hidden ?? {}).map(([name, value]) => (value ? <input key={name} type="hidden" name={name} value={value} /> : null))}
      {children}
      <FormMessage state={state} />
    </form>
  );
}

export function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn("min-h-12 w-full rounded-[10px] border border-border bg-card px-3.5 py-3 text-base text-foreground placeholder:text-muted-foreground transition-colors focus-visible:border-foreground focus-visible:outline-none", className)}
      {...props}
    />
  );
}

/** On/off row, drawn as the switch of the canvas. */
export function Toggle({ label, hint, ...props }: { label: string; hint?: string } & Omit<React.ComponentProps<"input">, "type">) {
  return (
    <label className={cn("flex min-h-12 items-center gap-3", props.disabled ? "opacity-60" : "cursor-pointer")}>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-medium">{label}</span>
        {hint ? <span className="block text-[13px] text-muted-foreground">{hint}</span> : null}
      </span>
      <input type="checkbox" role="switch" className="peer sr-only" {...props} />
      <span aria-hidden="true" className="relative h-7 w-12 shrink-0 rounded-full bg-[#c9ccc6] transition-colors after:absolute after:left-1 after:top-1 after:size-5 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-primary peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-ring" />
    </label>
  );
}

/** Second step of a deletion: the first tap only opens the question. */
export function ConfirmDelete({ action, hidden, label, question, className }: { action: (formData: FormData) => Promise<void>; hidden: Record<string, string>; label: string; question: string; className?: string }) {
  const [asking, setAsking] = React.useState(false);
  if (!asking) {
    return (
      <button type="button" onClick={() => setAsking(true)} className={cn("min-h-11 text-left text-sm font-medium text-danger", className)}>
        {label}
      </button>
    );
  }
  return (
    <form action={action} className="grid gap-2 rounded-2xl bg-danger-bg p-4">
      {Object.entries(hidden).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      <p className="text-[14px] text-danger">{question}</p>
      <div className="flex gap-4">
        <button type="submit" className="min-h-11 text-sm font-semibold text-danger">Apagar</button>
        <button type="button" onClick={() => setAsking(false)} className="min-h-11 text-sm font-medium text-foreground">Cancelar</button>
      </div>
    </form>
  );
}
