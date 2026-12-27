"use client";

import { ModelSelector } from "@/components/ui/model-selector";

interface ComposerModelSlotProps {
  visible: boolean;
  model: string;
  onModelChange: (model: string) => void;
  modelStorageKey?: string;
  showModelSelector: boolean;
  triggerClassName?: string;
}

export function ComposerModelSlot({
  visible,
  model,
  onModelChange,
  modelStorageKey,
  showModelSelector,
  triggerClassName = "h-9",
}: ComposerModelSlotProps) {
  if (!visible) return null;

  return (
    <ModelSelector
      value={model}
      onValueChange={onModelChange}
      modelStorageKey={modelStorageKey}
      showModelList={showModelSelector}
      triggerVariant="compact"
      iconOnlyOnMobile
      enablePickerShortcut
      triggerClassName={triggerClassName}
    />
  );
}
