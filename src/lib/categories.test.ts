import { describe, expect, it } from "vitest";
import {
  CATEGORIES,
  CATEGORY_LIST,
  DEFAULT_CATEGORY_ORDER,
  isCategory,
  moveCategoryInOrder,
  resolveCategoryOrder,
  type Category,
} from "@/lib/categories";

describe("isCategory", () => {
  it("accepts every built-in category key", () => {
    for (const key of Object.keys(CATEGORIES)) {
      expect(isCategory(key)).toBe(true);
    }
  });

  it("rejects unknown keys and the empty string", () => {
    expect(isCategory("")).toBe(false);
    expect(isCategory("Rush")).toBe(false);
    expect(isCategory("gym")).toBe(false);
  });

  it("rejects names inherited from Object.prototype", () => {
    for (const key of ["toString", "constructor", "__proto__", "hasOwnProperty"]) {
      expect(isCategory(key)).toBe(false);
    }
  });
});

describe("CATEGORY_LIST", () => {
  it("lists every category once", () => {
    expect(CATEGORY_LIST.map(([key]) => key).sort()).toEqual(Object.keys(CATEGORIES).sort());
  });
});

describe("resolveCategoryOrder", () => {
  it("uses the default order when nothing is saved", () => {
    expect(resolveCategoryOrder([])).toEqual(DEFAULT_CATEGORY_ORDER);
  });

  it("keeps a saved order and appends categories missing from it", () => {
    const result = resolveCategoryOrder(["school", "house"]);
    expect(result.slice(0, 2)).toEqual(["school", "house"]);
    expect([...result].sort()).toEqual([...DEFAULT_CATEGORY_ORDER].sort());
  });

  it("drops unknown keys", () => {
    const result = resolveCategoryOrder(["gym" as Category, "other"]);
    expect(result).not.toContain("gym");
    expect(result[0]).toBe("other");
    expect(result).toHaveLength(DEFAULT_CATEGORY_ORDER.length);
  });

  it("drops duplicate keys so no category appears twice", () => {
    const result = resolveCategoryOrder(["school", "other", "school"]);
    expect(result.slice(0, 2)).toEqual(["school", "other"]);
    expect(result).toHaveLength(DEFAULT_CATEGORY_ORDER.length);
    expect(new Set(result).size).toBe(result.length);
  });
});

describe("moveCategoryInOrder", () => {
  it("moves the dragged key onto the target's position", () => {
    expect(moveCategoryInOrder(["rush", "career", "school"], "school", "rush")).toEqual(["school", "rush", "career"]);
    expect(moveCategoryInOrder(["rush", "career", "school"], "rush", "school")).toEqual(["career", "school", "rush"]);
  });

  it("starts from the default order when none is saved", () => {
    const next = moveCategoryInOrder([], "lloyd", "rush");
    expect(next?.[0]).toBe("lloyd");
    expect(next).toHaveLength(DEFAULT_CATEGORY_ORDER.length);
  });

  it("returns null for the same key or keys not in the order", () => {
    expect(moveCategoryInOrder(["rush", "career"], "rush", "rush")).toBeNull();
    expect(moveCategoryInOrder(["rush", "career"], "school", "rush")).toBeNull();
    expect(moveCategoryInOrder(["rush", "career"], "rush", "school")).toBeNull();
  });

  it("does not mutate the input", () => {
    const input: Category[] = ["rush", "career"];
    moveCategoryInOrder(input, "career", "rush");
    expect(input).toEqual(["rush", "career"]);
  });
});
