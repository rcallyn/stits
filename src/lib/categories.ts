export type Category = "rush" | "career" | "school" | "house" | "other" | "lloyd";

export type CategoryMeta = {
  label: string;
};

export const CATEGORIES: Record<Category, CategoryMeta> = {
  rush: { label: "Rush" },
  career: { label: "Career" },
  school: { label: "School" },
  house: { label: "House Management" },
  other: { label: "Other" },
  lloyd: { label: "Lloyd" },
};

export const CATEGORY_LIST = Object.entries(CATEGORIES) as [Category, CategoryMeta][];

export function isCategory(value: string): value is Category {
  return Object.hasOwn(CATEGORIES, value);
}

export const DEFAULT_CATEGORY_ORDER: Category[] = CATEGORY_LIST.map(([key]) => key);

// Applies a user's saved order: drops unknown keys and duplicates (which
// would otherwise render a category twice) and appends any category
// missing from it, so newly added categories still show up. An empty saved
// order means "use the default".
export function resolveCategoryOrder(stored: Category[]): Category[] {
  if (stored.length === 0) return DEFAULT_CATEGORY_ORDER;
  return [
    ...stored.filter((c, i) => DEFAULT_CATEGORY_ORDER.includes(c) && stored.indexOf(c) === i),
    ...DEFAULT_CATEGORY_ORDER.filter((c) => !stored.includes(c)),
  ];
}

// Moves `dragged` to the position of `target`. Returns null when nothing
// should change (same key, or either key isn't in the current order).
export function moveCategoryInOrder(current: Category[], dragged: Category, target: Category): Category[] | null {
  if (dragged === target) return null;
  const next = [...(current.length > 0 ? current : DEFAULT_CATEGORY_ORDER)];
  const from = next.indexOf(dragged);
  const to = next.indexOf(target);
  if (from === -1 || to === -1) return null;
  next.splice(from, 1);
  next.splice(to, 0, dragged);
  return next;
}
