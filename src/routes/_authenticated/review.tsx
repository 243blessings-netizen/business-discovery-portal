import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import {
  addDays,
  BUCKETS,
  normalizeWeek,
  reviewStatus,
  weekEndOf,
  weekHasPayday,
  weekLabel,
} from "@/lib/budget";
import { balancesQuery, lineItemsQuery, profileQuery, weekQuery } from "@/lib/budget-queries";
import { formatMK, todayISO } from "@/lib/money";
import { cn } from "@/lib/utils";

function asOfFor(week: string, today: string): string {
  const end = weekEndOf(week);
  return end < today ? end : today;
}

export const Route = createFileRoute("/_authenticated/review")({
  validateSearch: z.object({ week: z.string().optional() }),
  loaderDeps: ({ search }) => ({ week: search.week }),
  loader: async ({ context, deps }) => {
    const today = todayISO();
    const week = normalizeWeek(deps.week, today);
    await Promise.all([
      context.queryClient.ensureQueryData(profileQuery()),
      context.queryClient.ensureQueryData(lineItemsQuery()),
      context.queryClient.ensureQueryData(weekQuery(week)),
      context.queryClient.ensureQueryData(balancesQuery(asOfFor(week, today))),
    ]);
  },
  head: () => ({
    meta: [
      { title: "Sunday Review — Pocketbook" },
      { name: "description", content: "Planned versus actual spending for the week." },
      { property: "og:title", content: "Sunday Review — Pocketbook" },
      { property: "og:description", content: "Planned versus actual spending for the week." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Review,
  errorComponent: ReviewError,
  notFoundComponent: ReviewMissing,
});

function ReviewError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <main className="flex min-h-[70vh] flex-col items-center justify-center gap-4 px-5 text-center">
      <h1 className="font-display text-2xl font-bold">The review didn't load</h1>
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

function ReviewMissing() {
  return (
    <main className="flex min-h-[70vh] items-center justify-center px-5 text-center">
      <h1 className="font-display text-2xl font-bold">Nothing here</h1>
    </main>
  );
}

function signed(amount: number): string {
  return `${amount >= 0 ? "+" : "−"}${formatMK(Math.abs(amount))}`;
}

function Review() {
  const search = Route.useSearch();
  const today = todayISO();
  const week = normalizeWeek(search.week, today);
  const { data: profile } = useSuspenseQuery(profileQuery());
  const { data: lineItems } = useSuspenseQuery(lineItemsQuery());
  const { data: weekData } = useSuspenseQuery(weekQuery(week));
  const { data: balances } = useSuspenseQuery(balancesQuery(asOfFor(week, today)));

  const paydayTransfers = weekHasPayday(week, profile.payday_day)
    ? Number(profile.tuition_monthly) + Number(profile.savings_monthly)
    : 0;

  const rows = BUCKETS.map((b) => {
    const planned =
      lineItems
        .filter((l) => l.bucket === b.key)
        .reduce((sum, l) => sum + Number(l.base_weekly), 0) +
      (b.key === "wealth" ? paydayTransfers : 0);
    const actual =
      weekData.spend.filter((s) => s.bucket === b.key).reduce((sum, s) => sum + s.spent, 0) +
      (b.key === "wealth" ? weekData.transfers : 0);
    return { ...b, planned, actual, variance: Math.round((planned - actual) * 100) / 100 };
  });

  const planned = rows.reduce((s, r) => s + r.planned, 0);
  const actual = rows.reduce((s, r) => s + r.actual, 0);
  const target = Number(profile.checking_target);
  const result = reviewStatus({ planned, actual, checking: balances.checking, target });
  const onTrack = result.status === "ON TRACK";
  const weekOver = weekEndOf(week) <= today;

  return (
    <main className="mx-auto w-full max-w-2xl px-5">
      <h1 className="pt-6 font-display text-3xl font-bold tracking-tight">Sunday Review</h1>

      <nav
        aria-label="Week"
        className="mt-4 flex items-center justify-between rounded-full border-2 border-foreground bg-card px-1.5 py-1"
      >
        <Button asChild variant="ghost" size="icon" className="rounded-full">
          <Link to="/review" search={{ week: addDays(week, -7) }} aria-label="Previous week">
            <ChevronLeft />
          </Link>
        </Button>
        <p className="text-sm font-bold">{weekLabel(week)}</p>
        <Button asChild variant="ghost" size="icon" className="rounded-full">
          <Link to="/review" search={{ week: addDays(week, 7) }} aria-label="Next week">
            <ChevronRight />
          </Link>
        </Button>
      </nav>

      <section
        aria-label="Result"
        className="mt-4 rounded-2xl border-2 border-foreground bg-card p-5"
      >
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-muted-foreground">Total weekly variance</p>
            <p
              data-testid="variance"
              className={cn(
                "mt-1 font-display text-2xl font-bold whitespace-nowrap tabular-nums sm:text-3xl",
                result.variance < 0 && "text-expense",
              )}
            >
              {signed(result.variance)}
            </p>
          </div>
          <span
            data-testid="status-badge"
            className={cn(
              "shrink-0 rounded-full px-3 py-1.5 text-xs font-bold tracking-wide",
              onTrack ? "bg-income text-primary-foreground" : "bg-expense text-primary-foreground",
            )}
          >
            {result.status}
          </span>
        </div>
        {!weekOver && (
          <p className="mt-2 text-sm text-muted-foreground">
            This week is still running — figures are so far.
          </p>
        )}
      </section>

      <section aria-label="Planned versus actual" className="mt-6">
        <h2 className="text-xs font-bold uppercase tracking-[0.16em]">Planned vs actual</h2>
        <div className="mt-2 overflow-hidden rounded-2xl border bg-card">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th scope="col" className="px-4 py-2.5 font-medium">
                  Bucket
                </th>
                <th scope="col" className="px-2 py-2.5 text-right font-medium">
                  Planned
                </th>
                <th scope="col" className="px-4 py-2.5 text-right font-medium">
                  Actual
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((r) => (
                <tr key={r.key}>
                  <th scope="row" className="px-4 py-3 text-left font-semibold">
                    {r.label}
                    <span
                      className={cn(
                        "block text-xs font-bold tabular-nums",
                        r.variance < 0 ? "text-expense" : "text-income",
                      )}
                    >
                      {signed(r.variance)}
                    </span>
                  </th>
                  <td className="px-2 py-3 text-right align-top whitespace-nowrap tabular-nums">
                    {formatMK(r.planned)}
                  </td>
                  <td className="px-4 py-3 text-right align-top font-bold whitespace-nowrap tabular-nums">
                    {formatMK(r.actual)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-foreground font-bold">
                <th scope="row" className="px-4 py-3 text-left">
                  Total
                </th>
                <td className="px-2 py-3 text-right whitespace-nowrap tabular-nums">{formatMK(planned)}</td>
                <td className="px-4 py-3 text-right whitespace-nowrap tabular-nums">{formatMK(actual)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Planned is each line's Base amount; buffers are extra. Wealth Transfers counts the
          payday moves to Tuition and Binance.
        </p>
      </section>

      <section aria-label="Checking check" className="mt-6 rounded-2xl border bg-card p-5">
        <h2 className="text-xs font-bold uppercase tracking-[0.16em]">Checking vs target</h2>
        <dl className="mt-3 grid grid-cols-2 gap-4 text-sm">
          <div className="min-w-0">
            <dt className="text-muted-foreground">
              {weekOver ? "Checking at end of week" : "Checking now"}
            </dt>
            <dd className="font-display text-lg font-bold whitespace-nowrap tabular-nums">
              {formatMK(balances.checking)}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-muted-foreground">End-of-week target</dt>
            <dd className="font-display text-lg font-bold whitespace-nowrap tabular-nums">
              {formatMK(target)}
            </dd>
          </div>
        </dl>
        <p
          data-testid="checking-gap"
          className={cn(
            "mt-3 text-sm font-bold",
            result.checkingGap < 0 ? "text-expense" : "text-income",
          )}
        >
          {result.checkingGap < 0
            ? `${formatMK(Math.abs(result.checkingGap))} below target`
            : result.checkingGap === 0
              ? "Exactly on target"
              : `${formatMK(result.checkingGap)} above target`}
        </p>
      </section>
    </main>
  );
}
