import { expect, it } from "vitest";
import { dayAfter, dayOf } from "../src/shared/hitList";

it("starts a new day at 4 a.m.", () => {
  expect(dayOf(new Date(2026, 0, 1, 3, 59))).toBe("2025-12-31");
  expect(dayOf(new Date(2026, 0, 1, 4, 0))).toBe("2026-01-01");
  expect(dayOf(new Date(2026, 0, 1, 23, 59))).toBe("2026-01-01");
});

it("finds the next day across months, years and leap days", () => {
  expect(dayAfter("2026-12-31")).toBe("2027-01-01");
  expect(dayAfter("2028-02-28")).toBe("2028-02-29");
  expect(dayAfter("2026-03-08")).toBe("2026-03-09");
});
