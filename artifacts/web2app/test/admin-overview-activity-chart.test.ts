import { describe, expect, it } from "vitest";
import { formatUtcDay } from "../src/components/admin-overview-activity-chart";

describe("formatUtcDay", () => {
  it("formats OpenAPI date values parsed as JavaScript Date objects", () => {
    expect(formatUtcDay(new Date("2026-11-04T00:00:00.000Z"))).toBe("Nov 4");
  });

  it("formats date-only strings and safely handles malformed values", () => {
    expect(formatUtcDay("2026-11-04")).toBe("Nov 4");
    expect(formatUtcDay("not-a-date")).toBe("—");
  });
});
