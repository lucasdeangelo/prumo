import "server-only";

import type { GoalLink } from "@/lib/domain/investments";
import { createAdminClient } from "@/lib/supabase/admin";

export type LinkedAsset = GoalLink & { investmentId: string; goalId: string };

/**
 * Investments counting for these goals, valued today. Assets the owner chose not to bring or
 * removed do not count; withdrawn ones are kept here and dropped by goalProgress.
 */
export async function loadGoalLinks(goalIds: string[]): Promise<LinkedAsset[]> {
  if (goalIds.length === 0) return [];
  // One round trip: the link rows with their investment embedded.
  const { data, error } = await createAdminClient().from("goal_investments").select(GOAL_LINK_SELECT).in("goal_id", goalIds);
  // As before the merge into one query: a failed read shows the goals without investments.
  if (error) console.error("goal links", error.message);
  return linkedAssets((data ?? []) as unknown as GoalLinkRow[]);
}

/** Columns of goal_investments plus the investment, for embedding in other selects too. */
export const GOAL_LINK_SELECT = "goal_id, investment_id, mode, part_cents, investments(id, user_id, amount_cents, invested_cents, status, include, deleted_at)";

export type GoalLinkRow = {
  goal_id: string;
  investment_id: string;
  mode: "all" | "part";
  part_cents: number | null;
  investments: { id: string; user_id: string; amount_cents: number; invested_cents: number | null; status: GoalLink["status"]; include: boolean; deleted_at: string | null } | null;
};

/** Links whose investment still counts (brought into Prumo and not deleted). */
export function linkedAssets(rows: GoalLinkRow[]): LinkedAsset[] {
  return rows.flatMap((l) => {
    const a = l.investments;
    if (!a || !a.include || a.deleted_at) return [];
    return [
      {
        goalId: l.goal_id,
        investmentId: a.id,
        mode: l.mode,
        partCents: l.part_cents ?? null,
        ownerId: a.user_id,
        amountCents: a.amount_cents,
        investedCents: a.invested_cents ?? null,
        status: a.status,
      },
    ];
  });
}

export type AssetGoal = { goalId: string; name: string; scope: "mine" | "ours"; ownerId: string; mode: "all" | "part"; partCents: number | null };

/** Goals each asset counts for, for the chips on the lists ("Meta do casal · Reserva"). */
export async function loadAssetGoals(investmentIds: string[]): Promise<Map<string, AssetGoal[]>> {
  const out = new Map<string, AssetGoal[]>();
  if (investmentIds.length === 0) return out;
  // One round trip: the links with their goal embedded.
  const { data, error } = await createAdminClient()
    .from("goal_investments")
    .select("goal_id, investment_id, mode, part_cents, goals(id, name, scope, created_by, status)")
    .in("investment_id", investmentIds);
  if (error) console.error("asset goals", error.message);
  type Row = { goal_id: string; investment_id: string; mode: "all" | "part"; part_cents: number | null; goals: { id: string; name: string; scope: "mine" | "ours"; created_by: string; status: string } | null };
  const links = (data ?? []) as unknown as Row[];
  const goalById = new Map(links.flatMap((l) => (l.goals && l.goals.status !== "archived" ? [[l.goal_id, l.goals] as const] : [])));
  for (const l of links ?? []) {
    const g = goalById.get(l.goal_id as string);
    if (!g) continue;
    const list = out.get(l.investment_id as string) ?? [];
    list.push({ goalId: g.id as string, name: g.name as string, scope: g.scope as "mine" | "ours", ownerId: g.created_by as string, mode: l.mode as "all" | "part", partCents: (l.part_cents as number | null) ?? null });
    out.set(l.investment_id as string, list);
  }
  return out;
}

/** Assets of these people that count for a couple goal: the partner sees them with details. */
export async function assetsInCoupleGoals(investmentIds: string[]): Promise<Set<string>> {
  const goals = await loadAssetGoals(investmentIds);
  return new Set([...goals.entries()].filter(([, list]) => list.some((g) => g.scope === "ours")).map(([id]) => id));
}
