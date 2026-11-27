"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { Category, moveCategoryInOrder, resolveCategoryOrder } from "@/lib/categories";
import {
  ensureSettingsHydrated,
  getSettingsSnapshot,
  patchSettings,
  subscribeSettings,
  useSettingsFallback,
} from "@/hooks/settingsStore";

export function useCategoryOrder() {
  useEffect(() => {
    ensureSettingsHydrated();
  }, []);

  const fallback = useSettingsFallback();
  const settings = useSyncExternalStore(subscribeSettings, getSettingsSnapshot, () => fallback);
  const order = resolveCategoryOrder(settings.categoryOrder);

  const moveCategory = useCallback((dragged: Category, target: Category) => {
    const next = moveCategoryInOrder(getSettingsSnapshot().categoryOrder, dragged, target);
    if (next) patchSettings({ categoryOrder: next });
  }, []);

  return { order, moveCategory };
}
