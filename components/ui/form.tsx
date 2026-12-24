"use client";

import * as React from "react";
import { createPortal, useFormStatus } from "react-dom";

import { Outline } from "@/components/app/outline";
import { Button } from "@/components/ui/button";
import type { RouteKind } from "@/lib/client/route-kind";
import { cn } from "@/lib/utils";

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn("grid gap-1.5", className)}>
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint ? <span className="text-[13px] text-muted-foreground">{hint}</span> : null}
    </label>
  );
}

// "05 Componentes · Campos": 48px, 10px radius, line border that turns ink while focused.
const control =
  "min-h-12 w-full rounded-[10px] border border-border bg-card px-3.5 text-base text-foreground placeholder:text-muted-foreground transition-colors focus-visible:border-foreground focus-visible:outline-none";

export function Input({ className, ...props }: React.ComponentProps<"input">) {
  return <input className={cn(control, className)} {...props} />;
}

export function Select({ className, ...props }: React.ComponentProps<"select">) {
  return <select className={cn(control, "appearance-auto pr-8", className)} {...props} />;
}

/** `goes`: the action leads to another screen, and its outline shows on the tap. After an error it leaves, with the fields as they were. */
export function SubmitButton({ children, pendingText = "Salvando…", className, variant, goes }: { children: React.ReactNode; pendingText?: string; className?: string; variant?: "default" | "secondary" | "outline" | "ghost"; goes?: RouteKind }) {
  const { pending } = useFormStatus();
  return (
    <>
      <Button type="submit" disabled={pending} className={className} variant={variant}>
        {pending ? pendingText : children}
      </Button>
      {goes && pending ? <Passage kind={goes} /> : null}
    </>
  );
}

/** Covers the screen (not the tab bar) with the outline of the next one while an action leads to it. */
export function Passage({ kind }: { kind: RouteKind }) {
  return createPortal(
    <div data-passage="" className="fixed inset-x-0 bottom-0 top-[3px] z-20 overflow-hidden bg-background">
      <div className="mx-auto w-full max-w-2xl px-5 pt-[max(25px,env(safe-area-inset-top))]"><Outline kind={kind} /></div>
    </div>,
    document.body,
  );
}

export function FormMessage({ state }: { state?: { error?: string; ok?: string } }) {
  if (!state?.error && !state?.ok) return null;
  return (
    <p role={state.error ? "alert" : "status"} className={cn("rounded-[10px] px-3 py-2.5 text-sm", state.error ? "bg-danger-bg text-danger" : "bg-secondary text-secondary-foreground")}>
      {state.error ?? state.ok}
    </p>
  );
}

/** Segmented radio control for 2-3 options (e.g. saída/entrada), drawn like the "Quem paga" selector. */
export function Segmented({ name, options, defaultValue }: { name: string; options: Array<{ value: string; label: string }>; defaultValue: string }) {
  return (
    <div className="grid grid-flow-col auto-cols-fr gap-1 rounded-full bg-muted p-1" role="radiogroup">
      {options.map((option) => (
        <label key={option.value} className="relative">
          <input type="radio" name={name} value={option.value} defaultChecked={option.value === defaultValue} className="peer sr-only" />
          <span className="flex min-h-10 cursor-pointer items-center justify-center rounded-full text-sm font-medium text-muted-foreground transition peer-checked:bg-card peer-checked:font-semibold peer-checked:text-primary peer-checked:shadow-[0_1px_3px_rgba(18,21,18,0.1)] peer-focus-visible:ring-2 peer-focus-visible:ring-ring">
            {option.label}
          </span>
        </label>
      ))}
    </div>
  );
}
