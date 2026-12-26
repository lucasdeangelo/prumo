import "server-only";

import { capture } from "@/lib/mobile/http";

import * as cards from "./cards";
import * as core from "./core";
import * as couple from "./couple";
import * as imports from "./imports";
import * as investments from "./investments";
import * as plans from "./plans";
import * as purchases from "./purchases";
import * as settings from "./settings";

type Loader = (params: Record<string, string>, search: Record<string, string>) => Promise<unknown>;

/** Web route patterns, in the same shape as app/(app). ":name" captures one segment. */
const ROUTES: Array<[string, Loader]> = [
  ["overview", core.overview],
  ["monthly/:month", core.monthly],
  ["transactions/new", core.newTransaction],
  ["transactions/:id", core.transaction],
  ["transactions/:id/surprise", core.surprise],
  ["upcoming", core.upcoming],
  ["upcoming/new", core.newBill],
  ["upcoming/:id", core.bill],
  ["subscriptions", core.subscriptions],
  ["subscriptions/new", core.newSubscription],
  ["accounts/:id", core.account],
  ["help/updates", core.helpUpdates],
  ["purchases", purchases.home],
  ["purchases/new", purchases.newPlan],
  ["purchases/link", purchases.saveLink],
  ["purchases/reserve", purchases.reserve],
  ["purchases/lists", purchases.lists],
  ["purchases/lists/new", purchases.newList],
  ["purchases/lists/:id", purchases.list],
  ["purchases/lists/:id/debit", purchases.listDebit],
  ["purchases/:id", purchases.plan],
  ["purchases/:id/edit", purchases.editPlan],
  ["purchases/:id/links/:linkId", purchases.editLink],
  ["plans", plans.plans],
  ["plans/new", plans.newPlanning],
  ["plans/:id", plans.planning],
  ["plans/:id/edit", plans.editPlanning],
  ["plans/:id/items/:itemId", plans.planningItem],
  ["plans/:id/items/:itemId/payments/:paymentId", plans.planningPayment],
  ["cards", cards.cards],
  ["cards/:id/batch", cards.cardBatch],
  ["cards/:id/settle", cards.cardSettle],
  ["cards/:id/split", cards.cardSplit],
  ["cards/:id/item/:pid", cards.cardItem],
  ["connect", settings.connect],
  ["settings", settings.settings],
  ["settings/accounts", settings.manualAccounts],
  ["settings/connections", settings.connections],
  ["settings/connections/:itemId", settings.connection],
  ["settings/connections/:itemId/disconnect", settings.disconnect],
  ["settings/tags", settings.tags],
  ["settings/whatsapp", settings.whatsapp],
  ["settings/import", imports.importList],
  ["settings/import/:id", imports.importDraft],
  ["settings/import/:id/columns", imports.importColumns],
  ["settings/import/:id/review", imports.importReview],
  ["settings/import/:id/done", imports.importDone],
  ["couple", couple.couple],
  ["couple/approvals", couple.approvals],
  ["couple/approvals/new", couple.newApproval],
  ["couple/approvals/:id", couple.approval],
  ["couple/budget", couple.budget],
  ["couple/budget/setup", couple.budgetSetup],
  ["couple/free-money", couple.freeMoney],
  ["couple/goals", couple.goals],
  ["couple/goals/new", couple.newGoal],
  ["couple/goals/:id", couple.goal],
  ["couple/goals/:id/milestone/:pct", couple.milestone],
  ["couple/goals/:id/investments", investments.goalInvestments],
  ["investments", investments.investments],
  ["investments/new", investments.newInvestment],
  ["investments/:id", investments.investment],
  ["investments/:id/link", investments.investmentLink],
  ["investments/:id/movement", investments.investmentMovement],
  ["couple/retro/:month", couple.retro],
  ["privacy/preview", couple.privacyPreview],
  ["privacy/rules", couple.privacyRules],
  ["privacy/visibility", couple.privacyVisibility],
];

export function matchScreen(path: string[]): { load: Loader; params: Record<string, string> } | null {
  // Literal segments win over ":param" ones ("transactions/new" before "transactions/:id").
  let best: { load: Loader; params: Record<string, string>; score: number } | null = null;
  for (const [pattern, load] of ROUTES) {
    const parts = pattern.split("/");
    if (parts.length !== path.length) continue;
    const params: Record<string, string> = {};
    let score = 0;
    let ok = true;
    parts.forEach((part, i) => {
      if (part.startsWith(":")) params[part.slice(1)] = decodeURIComponent(path[i]);
      else if (part === path[i]) score++;
      else ok = false;
    });
    if (ok && (!best || score > best.score)) best = { load, params, score };
  }
  return best;
}

/**
 * Data of one screen by its web path ("/purchases/abc?m=1"), to go along with the answer of an action.
 * Undefined when the path is not a screen of the app or did not load: the app then asks for it.
 */
export async function loadScreen(to: string): Promise<{ path: string; data: unknown } | undefined> {
  const path = to.replace(/^\//, "");
  const [pathname, query = ""] = path.split("?");
  const match = matchScreen(pathname.split("/"));
  if (!match) return undefined;
  try {
    const outcome = await capture(() => match.load(match.params, Object.fromEntries(new URLSearchParams(query))));
    return outcome.kind === "ok" ? { path, data: outcome.value } : undefined;
  } catch (error) {
    console.error("mobile api: screen after action failed", error instanceof Error ? error.message : error);
    return undefined;
  }
}
