/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

import { useState, useCallback, useEffect, useMemo } from "react";
import { useSettings } from "@/contexts/settings-context";
import {
  DEFAULT_MODEL_ID,
  resolveSelectedModel,
} from "@/lib/chat/resolve-selected-model";

interface UseModelOptions {
  initialModel?: string;
  storageKey?: string;
  legacyStorageKey?: string;
  persistToLocalStorage?: boolean;
}

export function useModel({
  initialModel = DEFAULT_MODEL_ID,
  storageKey = "preferredModel",
  legacyStorageKey,
  persistToLocalStorage = true,
}: UseModelOptions = {}) {
  const { availableModels, enabledModels, hasLoaded } = useSettings();
  const [modelId, setModelId] = useState<string>(initialModel);
  const [hasHydrated, setHasHydrated] = useState(false);

  const availableModelIds = useMemo(
    () => availableModels.map((m) => m.id),
    [availableModels],
  );

  // Restore the user's last-selected model before any persistence writes occur.
  useEffect(() => {
    if (!persistToLocalStorage || typeof window === "undefined") {
      setHasHydrated(true);
      return;
    }

    try {
      const stored =
        localStorage.getItem(storageKey) ??
        (legacyStorageKey ? localStorage.getItem(legacyStorageKey) : null);
      if (stored && stored.trim().length > 0) {
        setModelId(stored.trim());
        if (legacyStorageKey && !localStorage.getItem(storageKey)) {
          localStorage.setItem(storageKey, stored.trim());
          localStorage.removeItem(legacyStorageKey);
        }
      }
    } catch {
      // Ignore storage access errors.
    }
    setHasHydrated(true);
  }, [legacyStorageKey, persistToLocalStorage, storageKey]);

  // Keep multiple pickers bound to the same storage key in sync (same tab & cross-tab).
  useEffect(() => {
    if (!persistToLocalStorage || typeof window === "undefined") return;

    const syncModel = (event: Event) => {
      const nextModel =
        event instanceof StorageEvent
          ? event.key === storageKey
            ? event.newValue
            : null
          : (event as CustomEvent<{ key: string; value: string }>).detail
                ?.key === storageKey
            ? (event as CustomEvent<{ key: string; value: string }>).detail
                .value
            : null;

      if (nextModel && nextModel.trim().length > 0) {
        setModelId(nextModel.trim());
      }
    };

    window.addEventListener("storage", syncModel);
    window.addEventListener("aibot:model-change", syncModel);
    return () => {
      window.removeEventListener("storage", syncModel);
      window.removeEventListener("aibot:model-change", syncModel);
    };
  }, [persistToLocalStorage, storageKey]);

  // Once both the stored selection and available catalog have loaded, fall back
  // gracefully if the saved model was removed, disabled, or uninstalled locally.
  useEffect(() => {
    if (!persistToLocalStorage || !hasHydrated || !hasLoaded) return;
    if (availableModelIds.length === 0) return;

    const resolved = resolveSelectedModel({
      candidate: modelId,
      fallback: initialModel,
      availableModelIds,
      enabledModelIds: enabledModels,
    });

    if (resolved !== modelId) {
      setModelId(resolved);
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem(storageKey, resolved);
        } catch {
          // Ignore storage write errors.
        }
        window.dispatchEvent(
          new CustomEvent("aibot:model-change", {
            detail: { key: storageKey, value: resolved },
          }),
        );
      }
    }
  }, [
    availableModelIds,
    enabledModels,
    hasHydrated,
    hasLoaded,
    initialModel,
    modelId,
    persistToLocalStorage,
    storageKey,
  ]);

  const setModelById = useCallback(
    (id: string) => {
      const next = id.trim();
      if (!next) return;
      setModelId(next);
      if (persistToLocalStorage && typeof window !== "undefined") {
        try {
          localStorage.setItem(storageKey, next);
        } catch {
          // Ignore storage write errors.
        }
        window.dispatchEvent(
          new CustomEvent("aibot:model-change", {
            detail: { key: storageKey, value: next },
          }),
        );
      }
    },
    [persistToLocalStorage, storageKey],
  );

  return {
    modelId,
    /** @deprecated Prefer looking up against availableModels in the selector */
    model: undefined as undefined,
    setModelId: setModelById,
  };
}
