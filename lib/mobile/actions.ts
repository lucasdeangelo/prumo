import "server-only";

import * as app from "@/app/(app)/actions";
import * as cards from "@/app/(app)/cards/actions";
import * as connect from "@/app/(app)/connect/actions";
import * as couple from "@/app/(app)/couple-actions";
import * as plan from "@/app/(app)/couple/plan-actions";
import * as invest from "@/app/(app)/investments/actions";
import * as manual from "@/app/(app)/investments/manual-actions";
import * as imports from "@/app/(app)/settings/import/actions";
import * as trip from "@/app/(app)/plans/actions";
import * as buy from "@/app/(app)/purchases/actions";

type Runner = (form: FormData, args: unknown[]) => Promise<unknown>;

// Adapters for the shapes the web uses: useActionState (state, form), <form action> (form)
// and direct calls (no input, or a single id).
const state = (fn: (s: undefined, f: FormData) => Promise<unknown>): Runner => (form) => fn(undefined, form);
const form = (fn: (f: FormData) => Promise<unknown>): Runner => (f) => fn(f);
const none = (fn: () => Promise<unknown>): Runner => () => fn();
const id = (fn: (value: string) => Promise<unknown>): Runner => (_, args) => fn(String(args[0] ?? ""));

/** The app sends a file as base64 (`content`, `fileName`); the web action takes a File. */
const file = (fn: (s: undefined, f: FormData) => Promise<unknown>): Runner => (sent) => {
  const data = new FormData();
  for (const key of ["planning", "item", "stop"]) if (sent.get(key)) data.set(key, String(sent.get(key)));
  data.set("file", new File([Buffer.from(String(sent.get("content") ?? ""), "base64")], String(sent.get("fileName") || "Arquivo")));
  return fn(undefined, data);
};

/** Every server action the app can call, by name. Sign-in and sign-up run on the device with Supabase. */
export const MOBILE_ACTIONS = {
  // Movimentações, contas futuras, assinaturas, ajustes
  createTransaction: state(app.createTransactionAction),
  updateTransaction: state(app.updateTransactionAction),
  deleteTransaction: form(app.deleteTransactionAction),
  createBill: state(app.createBillAction),
  payBill: form(app.payBillAction),
  cancelBill: form(app.cancelBillAction),
  createSubscription: state(app.createSubscriptionAction),
  subscriptionStatus: form(app.subscriptionStatusAction),
  taggedSubscription: form(app.taggedSubscriptionAction),
  detectSubscriptions: none(app.detectSubscriptionsAction),
  createTag: state(app.createTagAction),
  createRule: state(app.createRuleAction),
  deleteRule: form(app.deleteRuleAction),
  createManualAccount: state(app.createManualAccountAction),
  archiveAccount: form(app.archiveAccountAction),
  pluggySync: state(app.pluggySyncAction),
  whatsappCode: none(app.whatsappCodeAction),
  whatsappUnlink: none(app.whatsappUnlinkAction),
  // Casal e privacidade
  createInvite: none(couple.createInviteAction),
  joinHousehold: state(couple.joinHouseholdAction),
  leaveHousehold: none(couple.leaveHouseholdAction),
  updateMember: state(couple.updateMemberAction),
  decideProposal: form(couple.decideProposalAction),
  proposeSplit: form(couple.proposeSplitAction),
  setVisibility: form(couple.setVisibilityAction),
  setPartnerCard: form(couple.setPartnerCardAction),
  txPrivacy: form(couple.txPrivacyAction),
  surprise: state(couple.surpriseAction),
  clearSurprise: form(couple.clearSurpriseAction),
  createPrivacyRule: state(couple.createPrivacyRuleAction),
  deletePrivacyRule: form(couple.deletePrivacyRuleAction),
  // Orçamento, metas, combinados, dinheiro livre, retrospectiva
  proposeBudget: state(plan.proposeBudgetAction),
  toggleBudgetAlerts: form(plan.toggleBudgetAlertsAction),
  createGoal: state(plan.createGoalAction),
  confirmGoal: form(plan.confirmGoalAction),
  contribute: state(plan.contributeAction),
  proposeThreshold: state(plan.proposeThresholdAction),
  requestApproval: state(plan.requestApprovalAction),
  respondApproval: form(plan.respondApprovalAction),
  markTalked: form(plan.markTalkedAction),
  withdrawApproval: form(plan.withdrawApprovalAction),
  proposeFreeMoney: state(plan.proposeFreeMoneyAction),
  markRetroPoint: form(plan.markRetroPointAction),
  finishRetro: form(plan.finishRetroAction),
  settleMonth: form(plan.settleMonthAction),
  // Investimentos
  investmentPreference: form(invest.investmentPreferenceAction),
  linkInvestment: state(invest.linkInvestmentAction),
  unlinkInvestment: form(invest.unlinkInvestmentAction),
  createManualInvestment: state(manual.createManualInvestmentAction),
  recordMovement: state(manual.recordMovementAction),
  deleteManual: form(manual.deleteManualAction),
  // Cartões
  cycleOwner: form(cards.cycleOwnerAction),
  batchOwner: state(cards.batchOwnerAction),
  settleInvoice: form(cards.settleInvoiceAction),
  editCardItem: state(cards.editCardItemAction),
  // Compras
  createPlan: state(buy.createPlanAction),
  updatePlan: state(buy.updatePlanAction),
  planStatus: form(buy.planStatusAction),
  chooseLink: form(buy.chooseLinkAction),
  addSaving: state(buy.addSavingAction),
  pasteLink: form(buy.pasteLinkAction),
  saveLink: state(buy.saveLinkAction),
  updateLink: state(buy.updateLinkAction),
  removeLink: form(buy.removeLinkAction),
  linkCharge: form(buy.linkChargeAction),
  unlinkCharge: form(buy.unlinkChargeAction),
  saveReserve: state(buy.saveReserveAction),
  createList: state(buy.createListAction),
  addItem: state(buy.addItemAction),
  itemStatus: form(buy.itemStatusAction),
  updateItem: state(buy.updateItemAction),
  removeItem: form(buy.removeItemAction),
  repeatList: state(buy.repeatListAction),
  linkListDebit: state(buy.linkListDebitAction),
  // Planejamentos
  createPlanning: state(trip.createPlanningAction),
  updatePlanning: state(trip.updatePlanningAction),
  planningStatus: form(trip.planningStatusAction),
  deletePlanning: form(trip.deletePlanningAction),
  saveDay: state(trip.saveDayAction),
  saveStop: state(trip.saveStopAction),
  toggleStop: form(trip.toggleStopAction),
  deleteStop: form(trip.deleteStopAction),
  savePlanItem: state(trip.saveItemAction),
  togglePlanItem: form(trip.toggleItemAction),
  deletePlanItem: form(trip.deleteItemAction),
  reorderPlanItems: form(trip.reorderItemsAction),
  addPayment: state(trip.addPaymentAction),
  payPayment: state(trip.payPaymentAction),
  unpayPayment: form(trip.unpayPaymentAction),
  deletePayment: form(trip.deletePaymentAction),
  linkPayment: state(trip.linkPaymentAction),
  unlinkPayment: form(trip.unlinkPaymentAction),
  addQuote: state(trip.addQuoteAction),
  chooseQuote: form(trip.chooseQuoteAction),
  deleteQuote: form(trip.deleteQuoteAction),
  addPlanLink: state(trip.addLinkAction),
  deletePlanLink: form(trip.deleteLinkAction),
  addPlanFile: file(trip.addFileAction),
  deletePlanFile: form(trip.deleteFileAction),
  addGuest: state(trip.addGuestAction),
  guestStatus: form(trip.guestStatusAction),
  deleteGuest: form(trip.deleteGuestAction),
  reorderGuests: form(trip.reorderGuestsAction),
  // Conexão com bancos
  connectToken: none(connect.connectTokenAction),
  stageConnection: id(connect.stageConnectionAction),
  stageExisting: none(connect.stageExistingAction),
  failedConnection: id(connect.failedConnectionAction),
  setImport: form(connect.setImportAction),
  importConnection: id(connect.importConnectionAction),
  disconnect: form(connect.disconnectAction),
  // Importar extratos (the file goes as base64 in `content`, with `fileName`)
  uploadStatement: state(imports.uploadStatementAction),
  chooseImportAccount: state(imports.chooseImportAccountAction),
  saveImportMapping: state(imports.saveImportMappingAction),
  importRules: form(imports.importRulesAction),
  confirmImport: state(imports.confirmImportAction),
  undoImport: form(imports.undoImportAction),
  statementReminder: form(imports.statementReminderAction),
} satisfies Record<string, Runner>;
