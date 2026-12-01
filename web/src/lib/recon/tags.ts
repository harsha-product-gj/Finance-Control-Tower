// What the recon pipeline's tags mean (ingest/flipkart/recon2.py, split.py, files.py).
// Tags are stored as "<code> <label>", e.g. "F10 Tallied: delivered on both, paid".

export const tagCode = (tag?: string | null) => (tag ? tag.split(" ")[0]! : "");
export const tagLabel = (tag?: string | null) => (tag ? tag.slice(tag.indexOf(" ") + 1) : "");

/** Reconciliation state of an order item. */
export type ReconGroup = "reconciled" | "action" | "waiting" | "na";

export const RECON_GROUPS: { id: ReconGroup; label: string; help: string; color: string; tone: "success" | "warning" | "information" | "neutral" }[] = [
  { id: "reconciled", label: "Reconciled", help: "Flipkart, Unicommerce and the payout ledger agree", color: "var(--ds-background-success-bold)", tone: "success" },
  { id: "action", label: "Needs action", help: "A mismatch the team has to check or claim", color: "var(--ds-background-warning-bold)", tone: "warning" },
  { id: "waiting", label: "Waiting", help: "Still moving (in transit, customer return pending); no action yet", color: "var(--ds-background-information-bold)", tone: "information" },
  { id: "na", label: "Not in scope", help: "Flipkart-fulfilled (FBF) orders, not shipped by us", color: "var(--ds-chart-neutral)", tone: "neutral" },
];

const RECON_TAG_GROUP: Record<string, ReconGroup> = {
  F00: "na",
  F01: "reconciled", F02: "reconciled", F03: "reconciled", F04: "reconciled", F10: "reconciled",
  F41: "waiting", F42: "waiting", F60: "waiting",
};

/** Items with a gap tab always need action, whatever their recon tag says (e.g. SKU differs). */
export function reconGroup(reconTag?: string | null, gapTab?: string | null): ReconGroup {
  if (gapTab && gapTab !== "G8") return "action";
  return RECON_TAG_GROUP[tagCode(reconTag)] ?? "action";
}

/** Payout state of an order item. */
export type PayoutGroup = "paid" | "nodue" | "pending" | "disputed" | "notyet";

export const PAYOUT_GROUPS: { id: PayoutGroup; label: string; help: string; color: string; tone: "success" | "warning" | "danger" | "information" | "neutral" }[] = [
  { id: "paid", label: "Paid in full", help: "Payout received, NEFT/UTR in the Flipkart ledger", color: "var(--ds-background-success-bold)", tone: "success" },
  { id: "nodue", label: "No payout due", help: "Cancelled, RTO, customer return or superseded line", color: "var(--ds-chart-neutral)", tone: "neutral" },
  { id: "pending", label: "Pending", help: "Unpaid or part paid; within or past the payout cycle", color: "var(--ds-background-information-bold)", tone: "information" },
  { id: "disputed", label: "Zero or recovered", help: "Delivered or charged but nothing paid: check or dispute", color: "var(--ds-background-danger-bold)", tone: "danger" },
  { id: "notyet", label: "Not dispatched", help: "Order not shipped yet", color: "var(--ds-background-accent-gray-subtle)", tone: "neutral" },
];

export function payoutGroup(payoutTag?: string | null): PayoutGroup {
  switch (tagCode(payoutTag)) {
    case "P1": return "paid";
    case "P5": return "nodue";
    case "P6": return "notyet";
    case "P4": return "disputed";
    default: return "pending"; // P0 not in ledger, P2 part paid, P3 unpaid
  }
}

/** Gap tabs, as in the Fulfilment Recon A workbook and the Ops task sheet. */
export const GAP_TABS: Record<string, { name: string; what: string; team: string; priority: "High" | "Medium" | "Low" }> = {
  G1: { name: "Delivered, Flipkart cancelled, no payout", what: "Courier delivered; Flipkart shows cancelled/RTO and pays nothing. Get POD, raise a payment ticket.", team: "Logistics → Marketplace", priority: "High" },
  G2: { name: "Delivered, return cancelled, no payout", what: "Customer cancelled the return and kept the product; nothing settled in the ledger.", team: "Marketplace", priority: "High" },
  G3: { name: "RTO back, still open on Flipkart", what: "RTO back in the warehouse per Unicommerce; return still open on Flipkart.", team: "Warehouse → Marketplace", priority: "High" },
  G4: { name: "RTO not back", what: "RTO opened on Flipkart; not received in any warehouse per Unicommerce.", team: "Warehouse / Logistics", priority: "High" },
  G5: { name: "Refunded, product not back", what: "Customer already refunded or replaced; the product is not back yet.", team: "Marketplace + Warehouse", priority: "High" },
  G6: { name: "Customer returns waiting", what: "Open customer returns where Flipkart waits for the product before refund or replacement.", team: "Marketplace", priority: "Medium" },
  G7: { name: "Delivered in Unicommerce, not on Flipkart", what: "Unicommerce/courier says delivered; Flipkart still shows a pre-delivery status.", team: "Marketplace + Logistics", priority: "High" },
  G8: { name: "Other status mismatch", what: "Cancelled on Flipkart but shipped; delivered on Flipkart but not in Unicommerce; payout incomplete; late RTOs/returns.", team: "Mixed", priority: "Medium" },
  G9: { name: "Not in Unicommerce or SKU differs", what: "Flipkart items with no Unicommerce line, or Unicommerce shipped a different SKU/size.", team: "Warehouse + Catalog", priority: "Low" },
};
export const GAP_ORDER = Object.keys(GAP_TABS);

/** Task status counts as validated by the team. */
export const VALIDATED = new Set(["Confirmed", "Closed - no action"]);
