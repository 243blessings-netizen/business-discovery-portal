import { describe, expect, it } from "vitest";

import {
  allocate,
  cycleWeekNumber,
  fuelTopupAmount,
  paydayPlan,
  reviewStatus,
  weekHasPayday,
  weekStartOf,
} from "@/lib/budget";

describe("line-item base and contingency", () => {
  it("uses the Base first and leaves the buffer untouched", () => {
    expect(allocate(10000, 17500, 2500)).toMatchObject({
      baseLeft: 7500,
      contingencyUsed: 0,
      contingencyLeft: 2500,
      over: 0,
    });
  });

  it("spills past the Base into that line's own buffer (Fresh Market 17,500 + 2,500)", () => {
    expect(allocate(18500, 17500, 2500)).toMatchObject({
      baseLeft: 0,
      contingencyUsed: 1000,
      contingencyLeft: 1500,
      over: 0,
    });
  });

  it("reports what goes past Base and buffer (Weekend 77,000 + 13,000)", () => {
    expect(allocate(85000, 77000, 13000).contingencyLeft).toBe(5000);
    expect(allocate(95000, 77000, 13000)).toMatchObject({ contingencyLeft: 0, over: 5000 });
  });
});

describe("fuel card", () => {
  it("tops up 100 L at MK 5,863 per litre as MK 586,300", () => {
    expect(fuelTopupAmount(100, 5863)).toBe(586300);
  });
});

describe("payday sweep", () => {
  it("sends everything left after tuition and savings to the Emergency Fund, leaving zero", () => {
    const plan = paydayPlan({
      salary: 1_000_000,
      cashOut: 200_000,
      tuition: 140_000,
      savings: 100_000,
      keepForSpending: 600_000,
    });
    expect(plan.income).toBe(1_200_000);
    expect(plan.residual).toBe(360_000);
    expect(plan.unallocated).toBe(0);
  });

  it("flags a shortfall instead of a negative sweep", () => {
    const plan = paydayPlan({
      salary: 300_000,
      cashOut: 200_000,
      tuition: 140_000,
      savings: 100_000,
      keepForSpending: 400_000,
    });
    expect(plan.residual).toBe(0);
    expect(plan.shortfall).toBe(140_000);
  });
});

describe("weekly cycle", () => {
  it("runs weeks Monday to Sunday", () => {
    expect(weekStartOf("2026-12-26")).toBe("2026-12-21"); // Saturday
    expect(weekStartOf("2026-12-27")).toBe("2026-12-21"); // Sunday
    expect(weekStartOf("2026-12-28")).toBe("2026-12-28"); // Monday
  });

  it("anchors the cycle to payday on the 24th", () => {
    expect(weekHasPayday("2026-12-21", 24)).toBe(true);
    expect(weekHasPayday("2026-12-28", 24)).toBe(false);
    expect(cycleWeekNumber("2026-12-21", 24)).toBe(1);
    expect(cycleWeekNumber("2027-01-04", 24)).toBe(3);
  });
});

describe("Sunday review", () => {
  it("is ON TRACK when spending is within plan and checking meets the target", () => {
    expect(
      reviewStatus({ planned: 120000, actual: 110000, checking: 50000, target: 50000 }),
    ).toEqual({ variance: 10000, checkingGap: 0, status: "ON TRACK" });
  });

  it("is OVER BUDGET when spending passes the plan or checking is under target", () => {
    expect(
      reviewStatus({ planned: 120000, actual: 130000, checking: 80000, target: 50000 }).status,
    ).toBe("OVER BUDGET");
    expect(
      reviewStatus({ planned: 120000, actual: 100000, checking: 40000, target: 50000 }).status,
    ).toBe("OVER BUDGET");
  });
});
