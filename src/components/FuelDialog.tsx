import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { fuelTopupAmount } from "@/lib/budget";
import { logFuelMove, type Profile } from "@/lib/budget-queries";
import { formatMK, todayISO } from "@/lib/money";

export function FuelDialog({
  open,
  onOpenChange,
  profile,
  balance,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile: Profile;
  balance: number;
}) {
  const queryClient = useQueryClient();
  const topup = fuelTopupAmount(Number(profile.fuel_topup_litres), Number(profile.fuel_price));
  const drive = Number(profile.fuel_weekly_drive);

  const move = useMutation({
    mutationFn: logFuelMove,
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      toast.success("Fuel card updated");
      onOpenChange(false);
    },
    onError: (e) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Fuel Card</DialogTitle>
          <DialogDescription>Balance now: {formatMK(balance)}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <Button
            className="h-auto min-h-12 flex-col items-start gap-0.5 py-3 text-left whitespace-normal"
            disabled={move.isPending || topup <= 0}
            onClick={() => move.mutate({ kind: "fuel_topup", amount: topup, date: todayISO() })}
          >
            <span className="font-semibold">Add monthly top-up +{formatMK(topup)}</span>
            <span className="text-xs font-normal opacity-80">
              {Number(profile.fuel_topup_litres)} L at {formatMK(Number(profile.fuel_price))} per
              litre
            </span>
          </Button>
          <Button
            variant="outline"
            className="h-auto min-h-12 flex-col items-start gap-0.5 border-foreground py-3 text-left whitespace-normal"
            disabled={move.isPending || drive <= 0}
            onClick={() => move.mutate({ kind: "fuel_drive", amount: drive, date: todayISO() })}
          >
            <span className="font-semibold">Deduct this week's driving −{formatMK(drive)}</span>
            <span className="text-xs font-normal text-muted-foreground">
              The MK cash-out is deducted when you log payday.
            </span>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
