import { setVisibilityAction } from "@/app/(app)/couple-actions";
import { TapForm, TapOption } from "@/components/app/tap";

const OPTIONS = [
  { value: "private", label: "Só eu" },
  { value: "totals", label: "Totais" },
  { value: "details", label: "Detalhes" },
] as const;

/** Three-way choice per account (Só eu · Totais · Detalhes). Saves on tap; no notice to the partner. */
export function VisibilitySegment({ accountId, value, returnTo, accountName }: { accountId: string; value: "private" | "totals" | "details"; returnTo: string; accountName: string }) {
  return (
    <TapForm action={setVisibilityAction} fields={{ accountId, returnTo }} className="grid grid-cols-3 gap-1 rounded-full bg-muted p-1" aria-label={`O que seu par vê de ${accountName}`}>
      {OPTIONS.map((option) => (
        <TapOption key={option.value} name="visibility" value={option.value} current={value} className="min-h-10 rounded-full text-[13px] font-medium transition" on="bg-card font-semibold text-foreground shadow-[0_1px_3px_rgba(18,21,18,0.1)]" off="text-muted-foreground hover:text-foreground">
          {option.label}
        </TapOption>
      ))}
    </TapForm>
  );
}
