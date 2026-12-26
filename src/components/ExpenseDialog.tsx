import { useMutation, useQueryClient } from "@tanstack/react-query";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { BUCKETS, isValidISO, type Bucket } from "@/lib/budget";
import { logExpense, type LineItem } from "@/lib/budget-queries";
import { parseAmount, todayISO } from "@/lib/money";

export function ExpenseDialog({
  open,
  onOpenChange,
  lineItems,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lineItems: LineItem[];
}) {
  const queryClient = useQueryClient();
  const firstBucket = BUCKETS.find((b) => lineItems.some((l) => l.bucket === b.key))?.key;
  const [amount, setAmount] = useState("");
  const [bucketChoice, setBucketChoice] = useState<Bucket | null>(null);
  const [lineChoice, setLineChoice] = useState<string | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [amountError, setAmountError] = useState<string | undefined>(undefined);

  const bucket = bucketChoice ?? firstBucket ?? "responsibility";
  const options = lineItems.filter((l) => l.bucket === bucket);
  const lineId = options.some((l) => l.id === lineChoice) ? lineChoice : (options[0]?.id ?? null);

  const save = useMutation({
    mutationFn: logExpense,
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      toast.success("Expense logged");
      setAmount("");
      setNote("");
      setDate(null);
      onOpenChange(false);
    },
    onError: (e) => toast.error(e.message),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    const value = parseAmount(amount);
    if (value === null) {
      setAmountError("Enter an amount above zero, like 2500.");
      return;
    }
    setAmountError(undefined);
    const when = date ?? todayISO();
    if (lineId === null || !isValidISO(when)) return;
    save.mutate({
      line_item_id: lineId,
      amount: value,
      occurred_on: when,
      note: note.trim().slice(0, 120),
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Log expense</DialogTitle>
          <DialogDescription>Comes out of Checking and the line's weekly amount.</DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="grid gap-4">
          <MoneyField
            id="expense-amount"
            label="Amount (MK)"
            value={amount}
            onChange={setAmount}
            error={amountError}
            autoFocus
          />

          <div className="grid grid-cols-2 gap-3">
            <div className="grid min-w-0 gap-1.5">
              <Label htmlFor="expense-bucket">Bucket</Label>
              <Select
                value={bucket}
                onValueChange={(v) => {
                  const next = BUCKETS.find((b) => b.key === v);
                  if (next) setBucketChoice(next.key);
                }}
              >
                <SelectTrigger id="expense-bucket" className="h-11 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {BUCKETS.map((b) => (
                    <SelectItem key={b.key} value={b.key}>
                      {b.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid min-w-0 gap-1.5">
              <Label htmlFor="expense-line">Line item</Label>
              <Select
                value={lineId ?? ""}
                onValueChange={setLineChoice}
                disabled={options.length === 0}
              >
                <SelectTrigger id="expense-line" className="h-11 w-full">
                  <SelectValue placeholder="None yet" />
                </SelectTrigger>
                <SelectContent>
                  {options.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          {options.length === 0 && (
            <p className="text-sm text-muted-foreground">
              This bucket has no lines yet. Add one on the Plan tab.
            </p>
          )}

          <div className="grid gap-1.5">
            <Label htmlFor="expense-date">Date</Label>
            <Input
              id="expense-date"
              type="date"
              required
              value={date ?? todayISO()}
              onChange={(e) => setDate(e.target.value)}
              className="h-11"
            />
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="expense-note">Note (optional)</Label>
            <Input
              id="expense-note"
              maxLength={120}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="h-11"
            />
          </div>

          <DialogFooter>
            <Button type="submit" disabled={save.isPending || lineId === null} className="h-12">
              {save.isPending ? "Saving…" : "Save expense"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
