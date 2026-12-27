import { addDays, type WalletKey } from "@/lib/budget";

export type PaidFrom = "checking" | "fuel" | "emergency";
export type TransferTo = "tuition" | "savings" | "emergency";
export type IncomeTo = "checking" | "emergency" | "savings";

export const PAID_FROM: readonly { key: PaidFrom; label: string }[] = [
  { key: "checking", label: "FDH Checking" },
  { key: "fuel", label: "Fuel Card" },
  { key: "emergency", label: "Emergency Fund" },
];

export const TRANSFERS: readonly { to: TransferTo; label: string; kind: string }[] = [
  { to: "tuition", label: "Tuition Sinking Fund", kind: "tuition" },
  { to: "savings", label: "Binance Savings", kind: "savings" },
  { to: "emergency", label: "Emergency Sweep", kind: "emergency_sweep" },
];

export const INCOME_TO: readonly { key: IncomeTo; label: string; done: string }[] = [
  { key: "checking", label: "This week's Checking", done: "added to this week's Safe-to-Spend" },
  { key: "emergency", label: "Emergency Fund", done: "swept to the Emergency Fund" },
  { key: "savings", label: "Binance", done: "swept to Binance" },
];

type Common = { id: string; amount: number; date: string; note: string };

/** One thing logged with the + button. */
export type Entry =
  | (Common & { type: "expense"; lineItemId: string; wallet: PaidFrom })
  | (Common & { type: "transfer"; from: PaidFrom; to: TransferTo; outId: string; inId: string })
  | (Common & { type: "income"; to: IncomeTo });

export type FeedItem = {
  entry: Entry;
  lineName: string;
  createdAt: string;
  pending: boolean;
  failed: string | null;
};

export function paidFromLabel(wallet: string): string {
  return PAID_FROM.find((p) => p.key === wallet)?.label ?? wallet;
}

export function entryTitle(entry: Entry, lineName: string): string {
  if (entry.type === "expense") return lineName || "Expense";
  if (entry.type === "transfer") {
    return TRANSFERS.find((t) => t.to === entry.to)?.label ?? "Transfer";
  }
  return `Income → ${INCOME_TO.find((t) => t.key === entry.to)?.label ?? entry.to}`;
}

/** What entries still waiting to sync do to the pots (up to a date) and to a week's line spending. */
export function pendingEffects(entries: readonly Entry[], weekStart: string, asOf: string) {
  const balances: Record<WalletKey, number> = {
    checking: 0,
    fuel: 0,
    emergency: 0,
    tuition: 0,
    savings: 0,
  };
  const spend = new Map<string, number>();
  const weekEnd = addDays(weekStart, 7);
  for (const e of entries) {
    if (e.date <= asOf) {
      if (e.type === "expense") balances[e.wallet] -= e.amount;
      else if (e.type === "income") balances[e.to] += e.amount;
      else {
        balances[e.from] -= e.amount;
        balances[e.to] += e.amount;
      }
    }
    if (e.type === "expense" && e.date >= weekStart && e.date < weekEnd) {
      spend.set(e.lineItemId, (spend.get(e.lineItemId) ?? 0) + e.amount);
    }
  }
  return { balances, spend };
}
