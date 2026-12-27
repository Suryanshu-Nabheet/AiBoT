/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

export const DEFAULT_MODEL_ID = "openrouter/free";

export function resolveSelectedModel(params: {
  candidate: string | null | undefined;
  fallback?: string;
  availableModelIds: string[];
  enabledModelIds: string[];
}): string {
  const {
    candidate,
    fallback = DEFAULT_MODEL_ID,
    availableModelIds,
    enabledModelIds,
  } = params;

  const availableSet = new Set(availableModelIds);
  const enforceEnabled = enabledModelIds.length > 0;
  const enabledSet = new Set(enabledModelIds);

  const isUsable = (id: string | null | undefined): id is string => {
    const trimmed = id?.trim();
    if (!trimmed) return false;
    if (!availableSet.has(trimmed)) return false;
    if (enforceEnabled && !enabledSet.has(trimmed)) return false;
    return true;
  };

  const safeFallback = fallback.trim() || DEFAULT_MODEL_ID;
  if (isUsable(candidate)) return candidate.trim();
  if (isUsable(safeFallback)) return safeFallback;

  if (enforceEnabled) {
    const firstEnabledAvailable = availableModelIds.find((id) =>
      enabledSet.has(id),
    );
    if (firstEnabledAvailable) return firstEnabledAvailable;
  }

  return availableModelIds[0] ?? safeFallback;
}
