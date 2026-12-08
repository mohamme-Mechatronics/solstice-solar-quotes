import { beforeEach, describe, expect, it, vi } from "vitest";
import rows from "../../data/catalog/eve-hv-racks.json";
import seed from "@/data/seed-catalog.json";
import { sectionsOf } from "@/lib/catalog-sections";

const { store } = vi.hoisted(() => ({ store: new Map<string, unknown>() }));
vi.mock("idb-keyval", () => ({
  get: async (key: string) => store.get(key),
  set: async (key: string, value: unknown) => { store.set(key, value); },
}));
const { listCatalog } = await import("@/lib/local-db");

describe("EVE rack prices supplied in USD", () => {
  it.each([
    ["RACK_EVE_HV_51V_314AH", 2200],
    ["RACK_EVE_HV_6_MODULES", 13200],
    ["RACK_EVE_HV_8_MODULES", 17600],
    ["RACK_EVE_HV_9_MODULES", 19800],
    ["RACK_EVE_HV_10_MODULES", 22000],
    ["RACK_EVE_HV_13_MODULES", 28600],
    ["RACK_EVE_HV_14_MODULES", 30800],
    ["RACK_EVE_HV_15_MODULES", 33000],
    ["RACK_EVE_HV_CONTROL_BOX_BRACKET", 1400],
    ["RACK_EVE_HV_METAL_BASE", 100],
  ])("%s has the requested dollar price %s, excluding separate accessories", (key, price) => {
    const row = rows.find((r) => r.key === key);
    expect(row?.price).toBe(price);
    expect(seed.find((r) => r.key === key)?.price).toBe(price);
  });

  it.each(rows.filter((r) => r.key.includes("MODULES") || r.key.includes("314AH")))
    ("$key uses EVE cells rather than Greatpower", (row) => {
      expect(row.specs.some((s) => s.includes("EVE"))).toBe(true);
      expect(row.specs.join(" ")).not.toMatch(/greatpower/i);
      expect(seed.find((r) => r.key === row.key)?.specs).toEqual(row.specs);
    });

  it("the separate metal base supports five layers", () => {
    expect(rows.find((r) => r.key === "RACK_EVE_HV_METAL_BASE")?.specs).toContain("سعة القاعدة: حتى 5 طبقات");
  });
});

describe("racks reach an already-installed device", () => {
  beforeEach(() => store.clear());
  it("adds all ten rows in storage without overwriting an existing price", async () => {
    const old = seed.filter((r) => !r.key.startsWith("RACK_EVE_HV_"));
    const first = old[0];
    if (!first) throw new Error("Existing catalog required");
    store.set("rafal:catalog", old.map((r) => r.key === first.key ? { ...r, price: 123 } : r));
    const catalog = await listCatalog();
    expect(catalog.find((r) => r.key === first.key)?.price).toBe(123);
    for (const row of rows) {
      expect(catalog.filter((r) => r.key === row.key)).toHaveLength(1);
      expect(sectionsOf(row.key, row.category)).toEqual(["racks"]);
    }
  });
});