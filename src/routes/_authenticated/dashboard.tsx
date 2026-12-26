import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { FuelDialog } from "@/components/FuelDialog";
import { PaydayDialog } from "@/components/PaydayDialog";
import { Wordmark } from "@/components/Wordmark";
import { Button } from "@/components/ui/button";
import {
  allocate,
  BUCKETS,
  cycleWeekNumber,
  daysBetween,
  nextPayday,
  parseISO,
  WALLETS,
  weekLabel,
  weekStartOf,
} from "@/lib/budget";
import {
  balancesQuery,
  deleteExpense,
  lineItemsQuery,
  profileQuery,
  weekLogQuery,
  weekQuery,
  type LineItem,
} from "@/lib/budget-queries";
import { formatMK, todayISO } from "@/lib/money";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/dashboard")({
  loader: async ({ context }) => {
    const today = todayISO();
    const week = weekStartOf(today);
    await Promise.all([
      context.queryClient.ensureQueryData(profileQuery()),
      context.queryClient.ensureQueryData(lineItemsQuery()),
      context.queryClient.ensureQueryData(balancesQuery(today)),
      context.queryClient.ensureQueryData(weekQuery(week)),
      context.queryClient.ensureQueryData(weekLogQuery(week)),
    ]);
  },
  head: () => ({
    meta: [
      { title: "This week — Pocketbook" },
      { name: "description", content: "Your pots, this week's budget lines and buffers." },
      { property: "og:title", content: "This week — Pocketbook" },
      { property: "og:description", content: "Your pots, this week's budget lines and buffers." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Dashboard,
  errorComponent: PageError,
  notFoundComponent: PageMissing,
});

function PageError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <main className="flex min-h-[70vh] flex-col items-center justify-center gap-4 px-5 text-center">
      <h1 className="font-display text-2xl font-bold">Your Pocketbook didn't open</h1>
      <p className="text-muted-foreground">Check your connection and try again.</p>
      <Button
        onClick={() => {
          void router.invalidate();
          reset();
        }}
      >
        Try again
      </Button>
    </main>
  );
}

function PageMissing() {
  return (
    <main className="flex min-h-[70vh] items-center justify-center px-5 text-center">
      <h1 className="font-display text-2xl font-bold">Nothing here</h1>
    </main>
  );
}

function LineRow({ item, spent }: { item: LineItem; spent: number }) {
  const base = Number(item.base_weekly);
  const buffer = Number(item.contingency_weekly);
  const a = allocate(spent, base, buffer);
  const basePct = base > 0 ? (a.baseUsed / base) * 100 : spent > 0 ? 100 : 0;
  const bufferPct = buffer > 0 ? (a.contingencyUsed / buffer) * 100 : 0;
  const unset = base === 0 && buffer === 0;

  return (
    <li className="px-4 py-3.5" data-testid={`line-${item.name}`}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3">
        <p className="truncate font-semibold">{item.name}</p>
        <p className="shrink-0 text-sm tabular-nums">
          <span className="font-bold">{formatMK(spent)}</span>
          <span className="text-muted-foreground"> / {formatMK(base)}</span>
        </p>
      </div>

      {unset ? (
        <p className="mt-1 text-sm text-muted-foreground">
          No weekly amount set yet — add one on the Plan tab.
        </p>
      ) : (
        <>
          <div className="mt-2 flex gap-1.5" aria-hidden="true">
            <div className="h-2.5 flex-[3] overflow-hidden rounded-full bg-secondary">
              <div className="h-full rounded-full bg-primary" style={{ width: `${basePct}%` }} />
            </div>
            <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-secondary">
              <div
                className={cn("h-full rounded-full", a.over > 0 ? "bg-expense" : "bg-gold")}
                style={{ width: `${bufferPct}%` }}
              />
            </div>
          </div>
          <div className="mt-1.5 grid grid-cols-[minmax(0,1fr)_auto] gap-3 text-xs">
            <p className="text-muted-foreground">Base left {formatMK(a.baseLeft)}</p>
            {a.over > 0 ? (
              <p className="shrink-0 font-bold text-expense">Over by {formatMK(a.over)}</p>
            ) : (
              <p className={cn("shrink-0", a.contingencyUsed > 0 && "font-bold")}>
                Buffer left {formatMK(a.contingencyLeft)} of {formatMK(buffer)}
              </p>
            )}
          </div>
        </>
      )}
    </li>
  );
}

function Dashboard() {
  const today = todayISO();
  const week = weekStartOf(today);
  const { data: profile } = useSuspenseQuery(profileQuery());
  const { data: lineItems } = useSuspenseQuery(lineItemsQuery());
  const { data: balances } = useSuspenseQuery(balancesQuery(today));
  const { data: weekData } = useSuspenseQuery(weekQuery(week));
  const { data: log } = useSuspenseQuery(weekLogQuery(week));
  const queryClient = useQueryClient();

  const [paydayOpen, setPaydayOpen] = useState(false);
  const [fuelOpen, setFuelOpen] = useState(false);

  const firstName = profile.display_name.trim().split(/\s+/)[0] ?? "";
  const target = Number(profile.checking_target);
  const safeToSpend = Math.round((balances.checking - target) * 100) / 100;
  const payday = nextPayday(today, profile.payday_day);
  const daysToPayday = daysBetween(today, payday);
  const isPayday = parseISO(today).getDate() === profile.payday_day;
  const spentBy = new Map(weekData.spend.map((s) => [s.lineItemId, s.spent]));

  const remove = useMutation({
    mutationFn: deleteExpense,
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      toast.success("Expense removed");
    },
    onError: (e) => toast.error(e.message),
  });

  return (
    <main className="mx-auto w-full max-w-2xl px-5">
      <header className="flex items-center justify-between py-5">
        <Wordmark />
        <p className="text-sm font-medium text-muted-foreground">
          {firstName ? `Hello, ${firstName}` : "Hello"}
        </p>
      </header>

      <h1 className="font-display text-3xl font-bold tracking-tight">This week</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {weekLabel(week)} · Week {cycleWeekNumber(week, profile.payday_day)} of pay cycle ·{" "}
        {isPayday ? "Payday today" : `payday in ${daysToPayday} day${daysToPayday === 1 ? "" : "s"}`}
      </p>

      <section aria-label="Pots" className="mt-5 grid grid-cols-2 gap-3">
        <div className="col-span-2 rounded-2xl bg-primary p-5 text-primary-foreground shadow-soft">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium opacity-80">Safe-to-Spend this week</p>
              <p
                data-testid="safe-to-spend"
                className="mt-1 font-display text-3xl font-bold tracking-tight whitespace-nowrap sm:text-4xl tabular-nums"
              >
                {formatMK(safeToSpend)}
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              className="shrink-0"
              onClick={() => setPaydayOpen(true)}
            >
              Log payday
            </Button>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-4 border-t border-primary-foreground/25 pt-3 text-sm">
            <div className="min-w-0">
              <p className="opacity-75">Checking (FDH Bank)</p>
              <p data-testid="pot-checking" className="font-semibold whitespace-nowrap tabular-nums">
                {formatMK(balances.checking)}
              </p>
            </div>
            <div className="min-w-0">
              <p className="opacity-75">End-of-week target</p>
              <p className="font-semibold whitespace-nowrap tabular-nums">{formatMK(target)}</p>
            </div>
          </div>
        </div>

        {WALLETS.filter((w) => w.key !== "checking").map((w) => {
          const body = (
            <>
              <p className="text-sm font-semibold">{w.label}</p>
              <p className="text-xs text-muted-foreground">{w.hint}</p>
              <p
                data-testid={`pot-${w.key}`}
                className="mt-2 font-display text-lg font-bold whitespace-nowrap sm:text-xl tabular-nums"
              >
                {formatMK(balances[w.key])}
              </p>
            </>
          );
          return w.key === "fuel" ? (
            <button
              key={w.key}
              type="button"
              onClick={() => setFuelOpen(true)}
              className="min-w-0 cursor-pointer rounded-2xl border-2 border-foreground bg-card p-4 text-left focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden"
            >
              {body}
              <p className="mt-1 text-xs font-semibold underline underline-offset-2">
                Top up or deduct
              </p>
            </button>
          ) : (
            <div key={w.key} className="min-w-0 rounded-2xl border bg-card p-4">
              {body}
            </div>
          );
        })}
      </section>

      {BUCKETS.map((bucket) => {
        const items = lineItems.filter((l) => l.bucket === bucket.key);
        const isWealth = bucket.key === "wealth";
        if (items.length === 0 && !isWealth) return null;
        return (
          <section key={bucket.key} className="mt-8" aria-label={bucket.label}>
            <h2 className="text-xs font-bold uppercase tracking-[0.16em]">{bucket.label}</h2>
            {isWealth && (
              <p className="mt-2 rounded-2xl border bg-card px-4 py-3 text-sm">
                Moved to Tuition and Binance this week:{" "}
                <span className="font-bold tabular-nums">{formatMK(weekData.transfers)}</span>
              </p>
            )}
            {items.length > 0 && (
              <ul className="mt-2 divide-y rounded-2xl border bg-card">
                {items.map((item) => (
                  <LineRow key={item.id} item={item} spent={spentBy.get(item.id) ?? 0} />
                ))}
              </ul>
            )}
          </section>
        );
      })}

      <section className="mt-8" aria-label="This week's log">
        <h2 className="text-xs font-bold uppercase tracking-[0.16em]">This week's log</h2>
        {log.length === 0 ? (
          <p className="mt-2 rounded-2xl border border-dashed bg-card px-4 py-6 text-center text-sm text-muted-foreground">
            Nothing logged this week. Tap + to log an expense.
          </p>
        ) : (
          <ul className="mt-2 divide-y rounded-2xl border bg-card">
            {log.map((e) => (
              <li
                key={e.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{e.lineName}</p>
                  <p className="truncate text-sm text-muted-foreground">
                    {parseISO(e.occurred_on).toLocaleDateString("en-GB", {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                    })}
                    {e.note ? ` · ${e.note}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <p className="text-sm font-bold tabular-nums">{formatMK(e.amount)}</p>
                  <Button
                    variant="ghost"
                    size="icon"
                    disabled={remove.isPending && remove.variables === e.id}
                    onClick={() => remove.mutate(e.id)}
                    aria-label={`Remove ${e.lineName} ${formatMK(e.amount)}`}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <PaydayDialog
        open={paydayOpen}
        onOpenChange={setPaydayOpen}
        profile={profile}
        lineItems={lineItems}
      />
      <FuelDialog
        open={fuelOpen}
        onOpenChange={setFuelOpen}
        profile={profile}
        balance={balances.fuel}
      />
    </main>
  );
}
