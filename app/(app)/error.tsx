"use client";

import { useRouter } from "next/navigation";
import { startTransition } from "react";

import { Button } from "@/components/ui/button";

/** A screen that failed to load: the tab bar stays, and trying again keeps the person where they were. */
export default function AppError({ reset }: { error: Error; reset: () => void }) {
  const router = useRouter();
  return (
    <div role="alert" className="grid gap-4 pt-10 text-center">
      <h1 className="text-xl font-medium">Não foi possível carregar</h1>
      <p className="text-sm text-muted-foreground">Confira a internet. Se continuar, tente de novo em alguns minutos.</p>
      <Button
        variant="outline"
        onClick={() => startTransition(() => {
          router.refresh();
          reset();
        })}
      >
        Tentar de novo
      </Button>
    </div>
  );
}
