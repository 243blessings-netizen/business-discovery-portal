import { queryOptions } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesUpdate } from "@/integrations/supabase/types";
import { addDays, type Bucket, type WalletKey } from "@/lib/budget";

export type Profile = Tables<"profiles">;
export type LineItem = Tables<"line_items">;
export type Balances = Record<WalletKey, number>;

export const setupQuery = () =>
  queryOptions({
    queryKey: ["setup"],
    staleTime: Infinity,
    queryFn: async () => {
      const { error } = await supabase.rpc("ensure_setup");
      if (error) throw new Error("Could not set up your Pocketbook");
      return true;
    },
  });

export const profileQuery = () =>
  queryOptions({
    queryKey: ["profile"],
    queryFn: async (): Promise<Profile> => {
      const { data, error } = await supabase.from("profiles").select("*").maybeSingle();
      if (error || !data) throw new Error("Could not load your settings");
      return data;
    },
  });

export const lineItemsQuery = () =>
  queryOptions({
    queryKey: ["lineItems"],
    queryFn: async (): Promise<LineItem[]> => {
      const { data, error } = await supabase
        .from("line_items")
        .select("*")
        .eq("active", true)
        .order("bucket")
        .order("sort")
        .order("id");
      if (error) throw new Error("Could not load your budget lines");
      return data;
    },
  });

export const balancesQuery = (asOf: string) =>
  queryOptions({
    queryKey: ["balances", asOf],
    queryFn: async (): Promise<Balances> => {
      const { data, error } = await supabase.rpc("wallet_balances", { as_of: asOf });
      if (error) throw new Error("Could not load your balances");
      const out: Balances = { checking: 0, fuel: 0, emergency: 0, tuition: 0, savings: 0 };
      for (const row of data) {
        if (row.wallet in out) out[row.wallet as WalletKey] = Number(row.balance);
      }
      return out;
    },
  });

export type WeekSpend = { lineItemId: string; bucket: string; name: string; spent: number };

export const weekQuery = (weekStart: string) =>
  queryOptions({
    queryKey: ["week", weekStart],
    queryFn: async (): Promise<{ spend: WeekSpend[]; transfers: number }> => {
      const [spend, transfers] = await Promise.all([
        supabase.rpc("week_line_spend", { week_start: weekStart }),
        supabase.rpc("week_transfers", { week_start: weekStart }),
      ]);
      if (spend.error || transfers.error) throw new Error("Could not load this week");
      return {
        spend: spend.data.map((r) => ({
          lineItemId: r.line_item_id,
          bucket: r.bucket,
          name: r.name,
          spent: Number(r.spent),
        })),
        transfers: Number(transfers.data ?? 0),
      };
    },
  });

export type LogEntry = {
  id: string;
  amount: number;
  occurred_on: string;
  note: string;
  lineName: string;
  bucket: string;
};

export const weekLogQuery = (weekStart: string) =>
  queryOptions({
    queryKey: ["weekLog", weekStart],
    queryFn: async (): Promise<LogEntry[]> => {
      const { data, error } = await supabase
        .from("expenses")
        .select("id, amount, occurred_on, note, line_items(name, bucket)")
        .gte("occurred_on", weekStart)
        .lt("occurred_on", addDays(weekStart, 7))
        .order("occurred_on", { ascending: false })
        .order("id", { ascending: false })
        .limit(200);
      if (error) throw new Error("Could not load this week's log");
      return data.map((r) => ({
        id: r.id,
        amount: Number(r.amount),
        occurred_on: r.occurred_on,
        note: r.note,
        lineName: r.line_items?.name ?? "",
        bucket: r.line_items?.bucket ?? "",
      }));
    },
  });

// ---------- writes ----------

export async function logExpense(input: {
  line_item_id: string;
  amount: number;
  occurred_on: string;
  note: string;
}): Promise<void> {
  const { error } = await supabase.from("expenses").insert(input);
  if (error) throw new Error("Could not save this expense");
}

export async function deleteExpense(id: string): Promise<void> {
  const { error } = await supabase.from("expenses").delete().eq("id", id);
  if (error) throw new Error("Could not remove this expense");
}

export async function logPayday(input: {
  date: string;
  salary: number;
  cashOut: number;
  tuition: number;
  savings: number;
  residual: number;
}): Promise<void> {
  const batch_id = crypto.randomUUID();
  const row = (wallet: WalletKey, amount: number, kind: string, note: string) => ({
    wallet,
    amount,
    kind,
    note,
    occurred_on: input.date,
    batch_id,
  });
  const rows = [
    row("checking", input.salary, "salary", "Net salary"),
    row("fuel", -input.cashOut, "fuel_cashout", "Fuel cash-out"),
    row("checking", input.cashOut, "fuel_cashout", "Fuel cash-out"),
    row("checking", -input.tuition, "tuition", "To Tuition Sinking Fund"),
    row("tuition", input.tuition, "tuition", "Payday transfer"),
    row("checking", -input.savings, "savings", "To Binance savings"),
    row("savings", input.savings, "savings", "Payday transfer"),
    row("checking", -input.residual, "emergency_sweep", "Residual sweep"),
    row("emergency", input.residual, "emergency_sweep", "Residual sweep"),
  ].filter((r) => r.amount !== 0);
  const { error } = await supabase.from("wallet_moves").insert(rows);
  if (error) throw new Error("Could not log this payday");
}

export async function logFuelMove(input: {
  kind: "fuel_topup" | "fuel_drive";
  amount: number;
  date: string;
}): Promise<void> {
  const { error } = await supabase.from("wallet_moves").insert({
    wallet: "fuel",
    kind: input.kind,
    amount: input.kind === "fuel_topup" ? input.amount : -input.amount,
    note: input.kind === "fuel_topup" ? "Monthly top-up" : "Weekly driving",
    occurred_on: input.date,
  });
  if (error) throw new Error("Could not update the fuel card");
}

export async function saveProfile(userId: string, patch: TablesUpdate<"profiles">): Promise<void> {
  const { error } = await supabase
    .from("profiles")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", userId);
  if (error) throw new Error("Could not save your changes");
}

export async function saveLineItem(input: {
  id?: string;
  bucket: Bucket;
  name: string;
  base_weekly: number;
  contingency_weekly: number;
}): Promise<void> {
  const { id, ...values } = input;
  const { error } =
    id === undefined
      ? await supabase.from("line_items").insert({ ...values, sort: 99 })
      : await supabase.from("line_items").update(values).eq("id", id);
  if (error) throw new Error("Could not save this budget line");
}

export async function removeLineItem(id: string): Promise<void> {
  const { error } = await supabase.from("line_items").update({ active: false }).eq("id", id);
  if (error) throw new Error("Could not remove this budget line");
}

// ---------- export / import ----------

const PAGE = 1000;

export async function fetchAllExpenses(): Promise<LogEntry[]> {
  const out: LogEntry[] = [];
  for (let from = 0; ; ) {
    const { data, error } = await supabase
      .from("expenses")
      .select("id, amount, occurred_on, note, line_items(name, bucket)")
      .order("occurred_on")
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw new Error("Could not read your expenses");
    if (data.length === 0) break;
    for (const r of data) {
      out.push({
        id: r.id,
        amount: Number(r.amount),
        occurred_on: r.occurred_on,
        note: r.note,
        lineName: r.line_items?.name ?? "",
        bucket: r.line_items?.bucket ?? "",
      });
    }
    from += data.length;
  }
  return out;
}

export type MoveRow = { occurred_on: string; wallet: string; kind: string; amount: number; note: string };

export async function fetchAllMoves(): Promise<MoveRow[]> {
  const out: MoveRow[] = [];
  for (let from = 0; ; ) {
    const { data, error } = await supabase
      .from("wallet_moves")
      .select("occurred_on, wallet, kind, amount, note")
      .order("occurred_on")
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw new Error("Could not read your pot movements");
    if (data.length === 0) break;
    for (const r of data) out.push({ ...r, amount: Number(r.amount) });
    from += data.length;
  }
  return out;
}

export async function fetchAllLineItems(): Promise<LineItem[]> {
  const { data, error } = await supabase.from("line_items").select("*").order("id");
  if (error) throw new Error("Could not read your budget lines");
  return data;
}

export async function importExpenses(
  rows: { line_item_id: string; amount: number; occurred_on: string; note: string }[],
): Promise<void> {
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await supabase.from("expenses").insert(rows.slice(i, i + 500));
    if (error) throw new Error(`Import stopped after ${i} rows`);
  }
}
