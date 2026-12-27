import { isValidISO } from "@/lib/budget";

export type SmsResult = { amount: number | null; date: string | null; note: string; inflow: boolean };

const AMOUNT_RE =
  /\b(?:MWK|MK|K)\.?\s*([\d,]+(?:\.\d{1,2})?)|([\d,]+(?:\.\d{1,2})?)\s*(?:MWK|MK)\b/gi;
const NOT_THE_AMOUNT_RE = /(bal|fee|charge|commission|tax)[^\d]*$/i;
const PARTY_RE =
  /\b(?:to|at|from)\s+([A-Za-z][A-Za-z0-9&'’.\- ]{1,40}?)(?=\s+(?:on|ref|bal|trans|txn|fee|your|for|dated|at|to|from|via|new)\b|\s*[,;:(]|\.\s|\.$|\s+\d{5,}|$)/gi;
const NOT_A_PARTY_RE = /^(your|my|the|account|acc|wallet|a\/c)\b/i;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function iso(year: string, month: number, day: string): string {
  const y = year.length === 2 ? `20${year}` : year;
  return `${y}-${String(month).padStart(2, "0")}-${day.padStart(2, "0")}`;
}

function findDate(text: string, today: string): string | null {
  const candidates: string[] = [];
  const ymd = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(text);
  if (ymd) candidates.push(iso(ymd[1] ?? "", Number(ymd[2]), ymd[3] ?? ""));
  const dmy = /\b(\d{1,2})[/-](\d{1,2})[/-](\d{4}|\d{2})\b/.exec(text);
  if (dmy) candidates.push(iso(dmy[3] ?? "", Number(dmy[2]), dmy[1] ?? ""));
  const named = /\b(\d{1,2})[\s-]([A-Za-z]{3})[A-Za-z]*[\s,-]+(\d{4}|\d{2})\b/.exec(text);
  if (named) {
    const month = MONTHS.indexOf((named[2] ?? "").toLowerCase());
    if (month >= 0) candidates.push(iso(named[3] ?? "", month + 1, named[1] ?? ""));
  }
  return candidates.find((d) => isValidISO(d) && d <= today) ?? null;
}

/** Reads the amount, date and other party out of an FDH Bank, Airtel Money or Mpamba message. */
export function parseSms(text: string, today: string): SmsResult {
  let amount: number | null = null;
  let fallback: number | null = null;
  for (const m of text.matchAll(AMOUNT_RE)) {
    const value = Number((m[1] ?? m[2] ?? "").replace(/,/g, ""));
    if (!(value > 0)) continue;
    fallback ??= value;
    if (!NOT_THE_AMOUNT_RE.test(text.slice(Math.max(0, m.index - 24), m.index))) {
      amount = value;
      break;
    }
  }

  let note = "";
  for (const m of text.matchAll(PARTY_RE)) {
    const party = (m[1] ?? "").trim().replace(/\.+$/, "");
    if (party.length > 1 && !NOT_A_PARTY_RE.test(party)) {
      note = party.slice(0, 60);
      break;
    }
  }

  const inflow =
    /\b(received|credited|deposit(ed)?|cash[- ]?in|refund(ed)?)\b/i.test(text) &&
    !/\b(debited|sent|paid|purchase|withdrawn?)\b/i.test(text);

  return { amount: amount ?? fallback, date: findDate(text, today), note, inflow };
}
