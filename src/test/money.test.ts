import { describe, expect, it } from "vitest";

import { balance, formatMK, parseAmount } from "@/lib/money";

describe("money rules", () => {
  it("shows amounts in Malawian kwacha", () => {
    expect(formatMK(1500)).toBe("MK 1,500.00");
    expect(formatMK(-250.5)).toBe("-MK 250.50");
  });

  it("works out what is left as income minus spending", () => {
    expect(balance(100000, 35500.5)).toBe(64499.5);
    expect(balance(1000, 2500)).toBe(-1500);
  });

  it("only accepts positive amounts", () => {
    expect(parseAmount("12,500")).toBe(12500);
    expect(parseAmount("0")).toBeNull();
    expect(parseAmount("-5")).toBeNull();
    expect(parseAmount("abc")).toBeNull();
  });
});
