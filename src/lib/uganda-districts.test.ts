import { describe, expect, it } from "vitest";
import { isUgandaDistrict, UGANDA_DISTRICTS } from "./uganda-districts";

describe("UGANDA_DISTRICTS", () => {
  it("has 135 districts plus Kampala, each once", () => {
    expect(UGANDA_DISTRICTS).toHaveLength(136);
    expect(new Set(UGANDA_DISTRICTS).size).toBe(136);
  });

  it("is in alphabetical order", () => {
    expect([...UGANDA_DISTRICTS]).toEqual([...UGANDA_DISTRICTS].sort());
  });

  it("knows a district from free text", () => {
    expect(isUgandaDistrict("Kampala")).toBe(true);
    expect(isUgandaDistrict("Wakiso")).toBe(true);
    expect(isUgandaDistrict("kampala")).toBe(false);
    expect(isUgandaDistrict("Kampala, Uganda")).toBe(false);
  });
});
