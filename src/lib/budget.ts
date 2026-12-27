export type Bucket = "responsibility" | "lifestyle" | "wealth";
export type WalletKey = "checking" | "fuel" | "emergency" | "tuition" | "savings";

export const BUCKETS: readonly { key: Bucket; label: string }[] = [
  { key: "responsibility", label: "Responsibility" },
  { key: "lifestyle", label: "Lifestyle & Social" },
  { key: "wealth", label: "Wealth Transfers" },
];

export const WALLETS: readonly { key: WalletKey; label: string; hint: string }[] = [
  { key: "checking", label: "Checking Account", hint: "FDH Bank" },
  { key: "fuel", label: "Fuel Card", hint: "Top-ups, driving, cash-outs" },
  { key: "emergency", label: "Emergency Fund", hint: "Short-term" },
  { key: "tuition", label: "Tuition Sinking Fund", hint: "University invoices" },
  { key: "savings", label: "Long-Term Savings", hint: "Binance USDT/USDC" },
];

export function bucketLabel(bucket: string): string {
  return BUCKETS.find((b) => b.key === bucket)?.label ?? bucket;
}

export function walletLabel(wallet: string): string {
  return WALLETS.find((w) => w.key === wallet)?.label ?? wallet;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Spending uses a line's Base first, then spills into that line's own buffer. */
export function allocate(spent: number, base: number, contingency: number) {
  const baseUsed = Math.min(spent, base);
  const spill = Math.max(0, spent - base);
  const contingencyUsed = Math.min(spill, contingency);
  return {
    baseUsed: round2(baseUsed),
    baseLeft: round2(base - baseUsed),
    contingencyUsed: round2(contingencyUsed),
    contingencyLeft: round2(contingency - contingencyUsed),
    over: round2(Math.max(0, spill - contingency)),
  };
}

export function fuelTopupAmount(litres: number, pricePerLitre: number): number {
  return round2(litres * pricePerLitre);
}

/** Payday: after tuition, savings and the cash kept for spending, everything left goes to the Emergency Fund. */
export function paydayPlan(input: {
  salary: number;
  cashOut: number;
  tuition: number;
  savings: number;
  keepForSpending: number;
}) {
  const income = round2(input.salary + input.cashOut);
  const afterAllocations = round2(
    income - input.tuition - input.savings - input.keepForSpending,
  );
  const residual = Math.max(0, afterAllocations);
  return {
    income,
    residual,
    shortfall: round2(Math.max(0, -afterAllocations)),
    unallocated: round2(afterAllocations - residual),
  };
}

/** Sunday review: variance is planned minus actual; on track needs both spending and checking in line. */
export function reviewStatus(input: {
  planned: number;
  actual: number;
  checking: number;
  target: number;
}) {
  const variance = round2(input.planned - input.actual);
  const checkingGap = round2(input.checking - input.target);
  return {
    variance,
    checkingGap,
    status: variance >= 0 && checkingGap >= 0 ? ("ON TRACK" as const) : ("OVER BUDGET" as const),
  };
}

// ---------- dates (plain YYYY-MM-DD strings, local calendar) ----------

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseISO(iso: string): Date {
  const m = DATE_RE.exec(iso);
  return new Date(Number(m?.[1] ?? 1970), Number(m?.[2] ?? 1) - 1, Number(m?.[3] ?? 1));
}

export function toISO(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

export function isValidISO(iso: string): boolean {
  return DATE_RE.test(iso) && toISO(parseISO(iso)) === iso;
}

export function addDays(iso: string, days: number): string {
  const d = parseISO(iso);
  d.setDate(d.getDate() + days);
  return toISO(d);
}

export function daysBetween(fromISO: string, toISODate: string): number {
  return Math.round((parseISO(toISODate).getTime() - parseISO(fromISO).getTime()) / 86_400_000);
}

/** Weeks run Monday to Sunday. */
export function weekStartOf(iso: string): string {
  const day = parseISO(iso).getDay(); // 0 = Sunday
  return addDays(iso, day === 0 ? -6 : 1 - day);
}

export function weekEndOf(weekStart: string): string {
  return addDays(weekStart, 6);
}

export function normalizeWeek(week: string | undefined, today: string): string {
  return weekStartOf(week !== undefined && isValidISO(week) ? week : today);
}

export function weekLabel(weekStart: string): string {
  const fmt = (iso: string, withYear: boolean) =>
    parseISO(iso).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      ...(withYear ? { year: "numeric" as const } : {}),
    });
  return `${fmt(weekStart, false)} – ${fmt(weekEndOf(weekStart), true)}`;
}

/** The most recent payday on or before the given date. */
export function lastPayday(iso: string, paydayDay: number): string {
  const d = parseISO(iso);
  const candidate = new Date(d.getFullYear(), d.getMonth(), paydayDay);
  if (candidate.getTime() > d.getTime()) candidate.setMonth(candidate.getMonth() - 1);
  return toISO(candidate);
}

/** The first payday after the given date. */
export function nextPayday(iso: string, paydayDay: number): string {
  const d = parseISO(iso);
  const candidate = new Date(d.getFullYear(), d.getMonth(), paydayDay);
  if (candidate.getTime() <= d.getTime()) candidate.setMonth(candidate.getMonth() + 1);
  return toISO(candidate);
}

export function weekHasPayday(weekStart: string, paydayDay: number): boolean {
  return lastPayday(weekEndOf(weekStart), paydayDay) >= weekStart;
}

/** Week 1 is the Monday–Sunday week that contains the latest payday. */
export function cycleWeekNumber(weekStart: string, paydayDay: number): number {
  const payWeek = weekStartOf(lastPayday(weekEndOf(weekStart), paydayDay));
  return daysBetween(payWeek, weekStart) / 7 + 1;
}

/** Cash to keep in checking so the weekly plan is covered until the next payday. */
export function cycleSpendingReserve(
  weeklyPlanned: number,
  paydayISO: string,
  paydayDay: number,
): number {
  const days = daysBetween(paydayISO, nextPayday(paydayISO, paydayDay));
  return Math.round((weeklyPlanned * days) / 7);
}

// ---------- pacing, buffer health and week close ----------

type Plannable = { id: string; base_weekly: number; contingency_weekly: number };

/** Days left until Sunday night, counting today. */
export function daysLeftInWeek(today: string): number {
  return daysBetween(today, weekEndOf(weekStartOf(today))) + 1;
}

/** Daily Safe-to-Spend Pace: what is left to spend divided by the days left until Sunday night. */
export function dailyPace(remaining: number, today: string): number {
  return Math.max(0, Math.floor(remaining / daysLeftInWeek(today)));
}

/** Base money not yet spent across the given lines. */
export function baseLeft(items: readonly Plannable[], spentBy: ReadonlyMap<string, number>): number {
  return round2(
    items.reduce(
      (sum, l) =>
        sum + allocate(spentBy.get(l.id) ?? 0, Number(l.base_weekly), Number(l.contingency_weekly)).baseLeft,
      0,
    ),
  );
}

/** Base and buffer money not yet spent across the given lines. */
export function unusedPlan(items: readonly Plannable[], spentBy: ReadonlyMap<string, number>): number {
  return round2(
    items.reduce((sum, l) => {
      const a = allocate(spentBy.get(l.id) ?? 0, Number(l.base_weekly), Number(l.contingency_weekly));
      return sum + a.baseLeft + a.contingencyLeft;
    }, 0),
  );
}

/** A line is flagged once 80% of its Base and buffer combined is used. */
export function lineHealth(spent: number, base: number, contingency: number) {
  const limit = base + contingency;
  const usedShare = limit > 0 ? spent / limit : 0;
  return { usedShare, warn: limit > 0 && usedShare >= 0.8 };
}

/** Week close: the unused plan money that is really sitting in Checking above the target. */
export function rolloverAmount(input: { unused: number; checking: number; target: number }): number {
  return round2(Math.max(0, Math.min(input.unused, input.checking - input.target)));
}
