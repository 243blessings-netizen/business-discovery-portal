import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { MoneyField } from "@/components/MoneyField";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cycleSpendingReserve, isValidISO, paydayPlan } from "@/lib/budget";
import { logPayday, type LineItem, type Profile } from "@/lib/budget-queries";
import { formatMK, parseAmount, parseAmountOrZero, todayISO } from "@/lib/money";

function Step({ label, amount, strong }: { label: string; amount: string; strong?: boolean }) {
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 py-2.5">
      <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
        <Check className="size-3" />
      </span>
      <span className={strong ? "font-semibold" : ""}>{label}</span>
      <span className={`shrink-0 tabular-nums ${strong ? "font-bold" : "font-medium"}`}>
        {amount}
      </span>
    </li>
  );
}

export function PaydayDialog({
  open,
  onOpenChange,
  profile,
  lineItems,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile: Profile;
  lineItems: LineItem[];
}) {
  const queryClient = useQueryClient();
  const [salary, setSalary] = useState("");
  const [date, setDate] = useState<string | null>(null);
  const [keep, setKeep] = useState<string | null>(null);
  const [salaryError, setSalaryError] = useState<string | undefined>(undefined);

  const when = date ?? todayISO();
  const weeklyPlanned = lineItems.reduce(
    (sum, l) => sum + Number(l.base_weekly) + Number(l.contingency_weekly),
    0,
  );
  const suggestedKeep = isValidISO(when)
    ? cycleSpendingReserve(weeklyPlanned, when, profile.payday_day)
    : 0;
  const keepValue = keep === null ? suggestedKeep : (parseAmountOrZero(keep) ?? 0);
  const salaryValue = parseAmount(salary) ?? 0;

  const plan = paydayPlan({
    salary: salaryValue,
    cashOut: Number(profile.fuel_cashout),
    tuition: Number(profile.tuition_monthly),
    savings: Number(profile.savings_monthly),
    keepForSpending: keepValue,
  });

  const save = useMutation({
    mutationFn: logPayday,
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      toast.success("Payday logged and swept");
      setSalary("");
      setKeep(null);
      setDate(null);
      onOpenChange(false);
    },
    onError: (e) => toast.error(e.message),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (parseAmount(salary) === null) {
      setSalaryError("Enter your net salary.");
      return;
    }
    setSalaryError(undefined);
    if (!isValidISO(when) || plan.shortfall > 0) return;
    save.mutate({
      date: when,
      salary: salaryValue,
      cashOut: Number(profile.fuel_cashout),
      tuition: Number(profile.tuition_monthly),
      savings: Number(profile.savings_monthly),
      residual: plan.residual,
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Log payday</DialogTitle>
          <DialogDescription>Every kwacha gets a job. Nothing is left unallocated.</DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="grid gap-4">
          <div className="grid grid-cols-2 gap-3">
            <MoneyField
              id="payday-salary"
              label="Net salary (MK)"
              value={salary}
              onChange={setSalary}
              error={salaryError}
              autoFocus
            />
            <div className="grid gap-1.5">
              <Label htmlFor="payday-date">Date</Label>
              <Input
                id="payday-date"
                type="date"
                required
                value={when}
                onChange={(e) => setDate(e.target.value)}
                className="h-11"
              />
            </div>
          </div>

          <MoneyField
            id="payday-keep"
            label="Keep in Checking for spending until next payday (MK)"
            value={keep ?? String(suggestedKeep)}
            onChange={setKeep}
          />
          <p className="-mt-2 text-sm text-muted-foreground">
            Suggested from your weekly plan of {formatMK(weeklyPlanned)} (base + buffers).
          </p>

          <section aria-label="Payday Sweep Checklist" className="rounded-xl border-2 border-foreground p-4">
            <h3 className="text-sm font-bold uppercase tracking-wide">Payday Sweep Checklist</h3>
            <ul className="mt-2 divide-y text-sm">
              <Step label="Net salary into Checking" amount={`+${formatMK(salaryValue)}`} />
              <Step
                label="Fuel cash-out into Checking"
                amount={`+${formatMK(Number(profile.fuel_cashout))}`}
              />
              <Step
                label="Tuition Sinking Fund"
                amount={`−${formatMK(Number(profile.tuition_monthly))}`}
              />
              <Step
                label="Binance long-term savings"
                amount={`−${formatMK(Number(profile.savings_monthly))}`}
              />
              <Step label="Kept for spending" amount={`−${formatMK(keepValue)}`} />
              <Step
                label="Sweep to Emergency Fund"
                amount={`−${formatMK(plan.residual)}`}
                strong
              />
            </ul>
            <div className="mt-2 flex items-center justify-between border-t-2 border-foreground pt-3 text-sm font-bold">
              <span>Unallocated</span>
              <span data-testid="payday-unallocated" className="tabular-nums">
                {formatMK(plan.shortfall > 0 ? -plan.shortfall : plan.unallocated)}
              </span>
            </div>
            {plan.shortfall > 0 && salaryValue > 0 && (
              <p className="mt-2 text-sm font-medium text-destructive">
                Short by {formatMK(plan.shortfall)}. Lower the amount kept for spending.
              </p>
            )}
          </section>

          <DialogFooter>
            <Button
              type="submit"
              disabled={save.isPending || (plan.shortfall > 0 && salaryValue > 0)}
              className="h-12"
            >
              {save.isPending ? "Saving…" : "Confirm payday sweep"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
