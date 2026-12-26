import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import {
  createFileRoute,
  useNavigate,
  useRouter,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { Pencil, Plus } from "lucide-react";
import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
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
import { supabase } from "@/integrations/supabase/client";
import {
  bucketLabel,
  BUCKETS,
  isValidISO,
  WALLETS,
  walletLabel,
  weekStartOf,
  type Bucket,
} from "@/lib/budget";
import {
  balancesQuery,
  fetchAllExpenses,
  fetchAllLineItems,
  fetchAllMoves,
  importExpenses,
  lineItemsQuery,
  profileQuery,
  removeLineItem,
  saveLineItem,
  saveProfile,
  type LineItem,
  type Profile,
} from "@/lib/budget-queries";
import { deliverFile, parseCsv, toCsv } from "@/lib/csv";
import { formatMK, parseAmount, parseAmountOrZero, todayISO } from "@/lib/money";

export const Route = createFileRoute("/_authenticated/plan")({
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(profileQuery()),
      context.queryClient.ensureQueryData(lineItemsQuery()),
    ]);
  },
  head: () => ({
    meta: [
      { title: "Plan — Pocketbook" },
      { name: "description", content: "Your budget lines, amounts, pots and exports." },
      { property: "og:title", content: "Plan — Pocketbook" },
      { property: "og:description", content: "Your budget lines, amounts, pots and exports." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Plan,
  errorComponent: PlanError,
  notFoundComponent: PlanMissing,
});

function PlanError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <main className="flex min-h-[70vh] flex-col items-center justify-center gap-4 px-5 text-center">
      <h1 className="font-display text-2xl font-bold">Your plan didn't load</h1>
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

function PlanMissing() {
  return (
    <main className="flex min-h-[70vh] items-center justify-center px-5 text-center">
      <h1 className="font-display text-2xl font-bold">Nothing here</h1>
    </main>
  );
}

const heading = "text-xs font-bold uppercase tracking-[0.16em]";

// ---------- budget lines ----------

function LineDialog({
  open,
  onOpenChange,
  item,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: LineItem | null;
}) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(item?.name ?? "");
  const [bucket, setBucket] = useState<Bucket>(
    BUCKETS.find((b) => b.key === item?.bucket)?.key ?? "responsibility",
  );
  const [base, setBase] = useState(item ? String(Number(item.base_weekly)) : "");
  const [buffer, setBuffer] = useState(item ? String(Number(item.contingency_weekly)) : "");
  const [error, setError] = useState<string | undefined>(undefined);

  const done = async (message: string) => {
    await queryClient.invalidateQueries();
    toast.success(message);
    onOpenChange(false);
  };
  const save = useMutation({
    mutationFn: saveLineItem,
    onSuccess: () => done("Budget line saved"),
    onError: (e) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: removeLineItem,
    onSuccess: () => done("Budget line removed"),
    onError: (e) => toast.error(e.message),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    const b = parseAmountOrZero(base);
    const c = parseAmountOrZero(buffer);
    if (name.trim() === "" || b === null || c === null) {
      setError("Give the line a name and use plain numbers, like 17500.");
      return;
    }
    setError(undefined);
    save.mutate({
      ...(item ? { id: item.id } : {}),
      name: name.trim().slice(0, 60),
      bucket,
      base_weekly: b,
      contingency_weekly: c,
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">
            {item ? "Edit budget line" : "New budget line"}
          </DialogTitle>
          <DialogDescription>
            Each line has a weekly Base and its own Contingency Buffer.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="line-name">Name</Label>
            <Input
              id="line-name"
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-11"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="line-bucket">Bucket</Label>
            <Select
              value={bucket}
              onValueChange={(v) => {
                const next = BUCKETS.find((b) => b.key === v);
                if (next) setBucket(next.key);
              }}
            >
              <SelectTrigger id="line-bucket" className="h-11 w-full">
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
          <div className="grid grid-cols-2 gap-3">
            <MoneyField id="line-base" label="Base per week (MK)" value={base} onChange={setBase} />
            <MoneyField
              id="line-buffer"
              label="Buffer per week (MK)"
              value={buffer}
              onChange={setBuffer}
            />
          </div>
          {error !== undefined && (
            <p className="text-sm font-medium text-destructive">{error}</p>
          )}
          <DialogFooter className="gap-2">
            {item && (
              <Button
                type="button"
                variant="outline"
                className="h-11 border-destructive text-destructive hover:bg-destructive/10 hover:text-destructive"
                disabled={remove.isPending}
                onClick={() => remove.mutate(item.id)}
              >
                Remove line
              </Button>
            )}
            <Button type="submit" disabled={save.isPending} className="h-11">
              {save.isPending ? "Saving…" : "Save line"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------- amounts ----------

const AMOUNT_FIELDS = [
  { key: "checking_target", label: "End-of-week Checking target (MK)" },
  { key: "tuition_monthly", label: "Tuition Sinking Fund per payday (MK)" },
  { key: "savings_monthly", label: "Binance savings per payday (MK)" },
  { key: "fuel_cashout", label: "Fuel cash-out per payday (MK)" },
  { key: "fuel_weekly_drive", label: "Fuel used driving per week (MK)" },
  { key: "fuel_topup_litres", label: "Monthly fuel top-up (litres)" },
  { key: "fuel_price", label: "Fuel price per litre (MK)" },
] as const;

const OPENING_FIELDS = [
  { key: "open_checking", wallet: "checking" },
  { key: "open_fuel", wallet: "fuel" },
  { key: "open_emergency", wallet: "emergency" },
  { key: "open_tuition", wallet: "tuition" },
  { key: "open_savings", wallet: "savings" },
] as const;

type NumericKey = (typeof AMOUNT_FIELDS)[number]["key"] | (typeof OPENING_FIELDS)[number]["key"];

function SettingsForm({ profile, userId }: { profile: Profile; userId: string }) {
  const queryClient = useQueryClient();
  const [edits, setEdits] = useState<Partial<Record<NumericKey, string>>>({});
  const [name, setName] = useState<string | null>(null);
  const [paydayDay, setPaydayDay] = useState<string | null>(null);
  const [error, setError] = useState<string | undefined>(undefined);

  const valueOf = (key: NumericKey) => edits[key] ?? String(Number(profile[key]));
  const setValue = (key: NumericKey, value: string) => setEdits((p) => ({ ...p, [key]: value }));

  const save = useMutation({
    mutationFn: (patch: Parameters<typeof saveProfile>[1]) => saveProfile(userId, patch),
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      setEdits({});
      setName(null);
      setPaydayDay(null);
      toast.success("Saved");
    },
    onError: (e) => toast.error(e.message),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    const patch: Partial<Record<NumericKey, number>> = {};
    for (const f of [...AMOUNT_FIELDS, ...OPENING_FIELDS]) {
      const n = parseAmountOrZero(valueOf(f.key));
      if (n === null) {
        setError("Use plain numbers only, like 140000.");
        return;
      }
      patch[f.key] = n;
    }
    const day = Number(paydayDay ?? profile.payday_day);
    if (!Number.isInteger(day) || day < 1 || day > 28) {
      setError("Payday must be a day of the month from 1 to 28.");
      return;
    }
    setError(undefined);
    save.mutate({
      ...patch,
      payday_day: day,
      display_name: (name ?? profile.display_name).trim().slice(0, 60),
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-8">
      <section aria-label="Amounts and payday">
        <h2 className={heading}>Amounts &amp; payday</h2>
        <div className="mt-3 grid gap-4 rounded-2xl border bg-card p-4">
          {AMOUNT_FIELDS.map((f) => (
            <MoneyField
              key={f.key}
              id={f.key}
              label={f.label}
              value={valueOf(f.key)}
              onChange={(v) => setValue(f.key, v)}
            />
          ))}
          <div className="grid gap-1.5">
            <Label htmlFor="payday-day">Payday (day of the month)</Label>
            <Input
              id="payday-day"
              inputMode="numeric"
              value={paydayDay ?? String(profile.payday_day)}
              onChange={(e) => setPaydayDay(e.target.value)}
              className="h-11 text-base"
            />
          </div>
        </div>
      </section>

      <section aria-label="Starting balances">
        <h2 className={heading}>Starting balances</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          What each pot held before you started logging here.
        </p>
        <div className="mt-3 grid gap-4 rounded-2xl border bg-card p-4">
          {OPENING_FIELDS.map((f) => (
            <MoneyField
              key={f.key}
              id={f.key}
              label={`${walletLabel(f.wallet)} (MK)`}
              value={valueOf(f.key)}
              onChange={(v) => setValue(f.key, v)}
            />
          ))}
        </div>
      </section>

      <section aria-label="Your name">
        <h2 className={heading}>Your name</h2>
        <div className="mt-3 grid gap-1.5 rounded-2xl border bg-card p-4">
          <Label htmlFor="display-name">Name</Label>
          <Input
            id="display-name"
            maxLength={60}
            autoComplete="name"
            value={name ?? profile.display_name}
            onChange={(e) => setName(e.target.value)}
            className="h-11 text-base"
          />
        </div>
      </section>

      {error !== undefined && <p className="text-sm font-medium text-destructive">{error}</p>}
      <Button type="submit" disabled={save.isPending} className="h-12">
        {save.isPending ? "Saving…" : "Save changes"}
      </Button>
    </form>
  );
}

// ---------- export / import ----------

function normalizeDate(raw: string): string | null {
  const s = raw.trim();
  if (isValidISO(s)) return s;
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
  if (!m) return null;
  const iso = `${m[3] ?? ""}-${(m[2] ?? "").padStart(2, "0")}-${(m[1] ?? "").padStart(2, "0")}`;
  return isValidISO(iso) ? iso : null;
}

function DataSection() {
  const queryClient = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<{ log: Blob; balances: Blob } | null>(null);

  const prepare = useMutation({
    mutationFn: async () => {
      const today = todayISO();
      const [expenses, moves, balances] = await Promise.all([
        fetchAllExpenses(),
        fetchAllMoves(),
        queryClient.fetchQuery(balancesQuery(today)),
      ]);
      const log = toCsv([
        ["Date", "Week starting", "Bucket", "Line item", "Amount (MK)", "Note"],
        ...expenses.map((e) => [
          e.occurred_on,
          weekStartOf(e.occurred_on),
          bucketLabel(e.bucket),
          e.lineName,
          e.amount.toFixed(2),
          e.note,
        ]),
      ]);
      const bal = toCsv([
        [`Balances as of ${today}`],
        ["Pot", "Balance (MK)"],
        ...WALLETS.map((w) => [w.label, balances[w.key].toFixed(2)]),
        [""],
        ["Pot movements"],
        ["Date", "Pot", "Type", "Amount (MK)", "Note"],
        ...moves.map((m) => [
          m.occurred_on,
          walletLabel(m.wallet),
          m.kind,
          m.amount.toFixed(2),
          m.note,
        ]),
      ]);
      const type = "text/csv;charset=utf-8";
      return { log: new Blob([log], { type }), balances: new Blob([bal], { type }) };
    },
    onSuccess: (result) => setFiles(result),
    onError: (e) => toast.error(e.message),
  });

  const importer = useMutation({
    mutationFn: async (file: File) => {
      const table = parseCsv(await file.text());
      const header = (table[0] ?? []).map((h) => h.trim().toLowerCase());
      const col = (...names: string[]) => header.findIndex((h) => names.includes(h));
      const dateCol = col("date");
      const lineCol = col("line item", "line", "item");
      const amountCol = col("amount (mk)", "amount");
      const noteCol = col("note");
      if (dateCol < 0 || lineCol < 0 || amountCol < 0) {
        throw new Error("The file needs Date, Line item and Amount columns.");
      }
      const lines = await fetchAllLineItems();
      const byName = new Map(lines.map((l) => [l.name.trim().toLowerCase(), l.id]));
      const rows: Parameters<typeof importExpenses>[0] = [];
      let skipped = 0;
      for (const r of table.slice(1)) {
        const date = normalizeDate(r[dateCol] ?? "");
        const id = byName.get((r[lineCol] ?? "").trim().toLowerCase());
        const amount = parseAmount(r[amountCol] ?? "");
        if (date === null || id === undefined || amount === null) {
          skipped++;
          continue;
        }
        rows.push({
          line_item_id: id,
          amount,
          occurred_on: date,
          note: (noteCol >= 0 ? (r[noteCol] ?? "") : "").trim().slice(0, 120),
        });
      }
      await importExpenses(rows);
      return { added: rows.length, skipped };
    },
    onSuccess: async ({ added, skipped }) => {
      await queryClient.invalidateQueries();
      toast.success(
        `Imported ${added} expense${added === 1 ? "" : "s"}` +
          (skipped > 0 ? `, skipped ${skipped} that didn't match` : ""),
      );
    },
    onError: (e) => toast.error(e.message),
  });

  function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) importer.mutate(file);
  }

  return (
    <section aria-label="Export and import">
      <h2 className={heading}>Export &amp; import</h2>
      <div className="mt-3 grid gap-3 rounded-2xl border bg-card p-4">
        {files === null ? (
          <Button
            variant="outline"
            className="h-11 border-foreground"
            disabled={prepare.isPending}
            onClick={() => prepare.mutate()}
          >
            {prepare.isPending ? "Preparing…" : "Prepare CSV export"}
          </Button>
        ) : (
          <>
            <Button
              className="h-11"
              onClick={() => void deliverFile(files.log, "pocketbook-weekly-log.csv")}
            >
              Download weekly log
            </Button>
            <Button
              className="h-11"
              onClick={() => void deliverFile(files.balances, "pocketbook-balances.csv")}
            >
              Download balances
            </Button>
          </>
        )}
        <input
          ref={fileInput}
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          aria-label="CSV file to import"
          onChange={onFile}
        />
        <Button
          variant="outline"
          className="h-11 border-foreground"
          disabled={importer.isPending}
          onClick={() => fileInput.current?.click()}
        >
          {importer.isPending ? "Importing…" : "Import expenses from CSV"}
        </Button>
        <p className="text-sm text-muted-foreground">
          Import needs columns Date, Line item and Amount. Line item names must match your budget
          lines.
        </p>
      </div>
    </section>
  );
}

// ---------- page ----------

function Plan() {
  const { user } = Route.useRouteContext();
  const { data: profile } = useSuspenseQuery(profileQuery());
  const { data: lineItems } = useSuspenseQuery(lineItemsQuery());
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [editing, setEditing] = useState<{ item: LineItem | null; key: number } | null>(null);

  const weeklyBase = lineItems.reduce((s, l) => s + Number(l.base_weekly), 0);
  const weeklyBuffer = lineItems.reduce((s, l) => s + Number(l.contingency_weekly), 0);

  async function handleSignOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    void navigate({ to: "/auth", replace: true });
  }

  return (
    <main className="mx-auto grid w-full max-w-2xl gap-8 px-5">
      <div className="pt-6">
        <h1 className="font-display text-3xl font-bold tracking-tight">Plan</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Weekly plan: {formatMK(weeklyBase)} base + {formatMK(weeklyBuffer)} buffers.
        </p>
      </div>

      <section aria-label="Budget lines">
        <div className="flex items-center justify-between">
          <h2 className={heading}>Budget lines</h2>
          <Button
            size="sm"
            variant="outline"
            className="border-foreground"
            onClick={() => setEditing({ item: null, key: Date.now() })}
          >
            <Plus /> Add line
          </Button>
        </div>
        {BUCKETS.map((b) => {
          const items = lineItems.filter((l) => l.bucket === b.key);
          return (
            <div key={b.key} className="mt-4">
              <h3 className="text-sm font-bold">{b.label}</h3>
              {items.length === 0 ? (
                <p className="mt-2 rounded-2xl border border-dashed bg-card px-4 py-4 text-sm text-muted-foreground">
                  {b.key === "wealth"
                    ? "Tuition and Binance move automatically on payday. Add a line for any other transfer."
                    : "No lines yet."}
                </p>
              ) : (
                <ul className="mt-2 divide-y rounded-2xl border bg-card">
                  {items.map((item) => (
                    <li
                      key={item.id}
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{item.name}</p>
                        <p className="truncate text-sm text-muted-foreground tabular-nums">
                          Base {formatMK(Number(item.base_weekly))} · Buffer{" "}
                          {formatMK(Number(item.contingency_weekly))}
                        </p>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="shrink-0"
                        aria-label={`Edit ${item.name}`}
                        onClick={() => setEditing({ item, key: Date.now() })}
                      >
                        <Pencil />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </section>

      <SettingsForm profile={profile} userId={user.id} />
      <DataSection />

      <section aria-label="Account" className="pb-4">
        <p className="text-sm text-muted-foreground">Signed in as {user.email}</p>
        <Button
          variant="outline"
          className="mt-3 h-11 w-full border-foreground"
          onClick={() => void handleSignOut()}
        >
          Sign out
        </Button>
      </section>

      {editing !== null && (
        <LineDialog
          key={editing.key}
          open
          onOpenChange={(open) => {
            if (!open) setEditing(null);
          }}
          item={editing.item}
        />
      )}
    </main>
  );
}
