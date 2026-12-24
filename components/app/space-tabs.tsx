"use client";

import { useFormStatus } from "react-dom";

import { cn } from "@/lib/utils";

/** Meu | Nosso of the space form: the tapped one lights up at once and the screen dims until it changes. */
export function SpaceTabs({ space, colors }: { space: "meu" | "nosso"; colors: Record<"meu" | "nosso", string> }) {
  const { pending, data } = useFormStatus();
  const going = pending ? data.get("space") : null;
  const shown = going ?? space;
  return (
    <div className="grid flex-1 grid-cols-2 gap-1 rounded-full bg-muted p-1" role="group" aria-label="Espaço" data-going={going && going !== space ? "" : undefined}>
      {(["meu", "nosso"] as const).map((value) => (
        <button
          key={value}
          type="submit"
          name="space"
          value={value}
          disabled={pending}
          aria-pressed={value === shown}
          className={cn("min-h-10 rounded-full text-sm font-medium transition", value === shown ? "bg-card font-semibold shadow-[0_1px_3px_rgba(18,21,18,0.1)]" : "text-muted-foreground hover:text-foreground")}
          style={value === shown ? { color: colors[value] } : undefined}
        >
          {value === "meu" ? "Meu" : "Nosso"}
        </button>
      ))}
    </div>
  );
}
