import { useLocalSearchParams } from "expo-router";
import type { PlanKind } from "@domain/purchases";

import { Card, PageHeader } from "@/ui/kit";
import { PlanForm, type PlanDefaults } from "@/ui/purchase-forms";
import { Screen } from "@/ui/screen";

type Data = { partnerName: string | null; space: "meu" | "nosso"; today: string; kind: PlanKind | null; link: PlanDefaults["link"] };

export default function NewPlan() {
  const params = useLocalSearchParams<Record<string, string>>();
  const query = new URLSearchParams(Object.entries(params).filter(([k, v]) => ["tipo", "link", "linkTitle", "linkPrice", "linkStore", "linkImage"].includes(k) && typeof v === "string") as [string, string][]).toString();
  return (
    <Screen<Data> path={`purchases/new${query ? `?${query}` : ""}`} keyboard gap={0}>
      {(d) => (
        <>
          <PageHeader title="Novo plano" back="/purchases" />
          <Card><PlanForm key={`${d.kind}-${d.link?.url ?? ""}`} partnerName={d.partnerName} defaultSpace={d.space} today={d.today} defaults={{ kind: d.kind, link: d.link }} /></Card>
        </>
      )}
    </Screen>
  );
}
