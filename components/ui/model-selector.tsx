/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useModel } from "@/hooks/use-model";
import { useSettings } from "@/contexts/settings-context";
import { cn } from "@/lib/utils";
import { Check, ChevronDown, Cpu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IconTooltip } from "@/components/ui/icon-tooltip";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useTranslation } from "@/hooks/use-translation";
import { useModKey } from "@/hooks/use-mod-key";
import {
  getModelSearchKeywords,
  scoreCommandMatch,
} from "@/lib/command-palette/catalog";
import { BrandIcon } from "@/components/ui/brand-icon";
import {
  ThinkingModeSwitch,
  thinkingAccentTextClass,
} from "@/components/ui/thinking-mode-switch";
import {
  WebSearchModeSwitch,
  webSearchAccentTextClass,
} from "@/components/ui/web-search-mode-switch";
interface ModelSelectorProps {
  value?: string;
  onValueChange?: (value: string) => void;
  disabled?: boolean;
  triggerClassName?: string;
  modelStorageKey?: string;
  thinkingEnabled?: boolean;
  onThinkingChange?: (enabled: boolean) => void;
  webSearchEnabled?: boolean;
  onWebSearchChange?: (enabled: boolean) => void;
  showModelList?: boolean;
  triggerVariant?: "default" | "compact";
  /** Keep compact composer controls readable on narrow screens. */
  iconOnlyOnMobile?: boolean;
  /** Register ⌘/ (Ctrl+/) to open this picker (only one per screen). */
  enablePickerShortcut?: boolean;
}

type SelectorModel = {
  id: string;
  name: string;
  logo?: string;
  provider?: string;
};

function displayModelName(name: string) {
  return name.replace(" (Free)", "");
}

function ModelListItem({
  model,
  label,
  selected,
  onSelect,
}: {
  model: SelectorModel;
  label: string;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <CommandItem
      value={`${label} ${model.id}`}
      keywords={getModelSearchKeywords(model)}
      onSelect={onSelect}
      className="cursor-pointer flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm aria-selected:bg-blue-500/10 dark:aria-selected:bg-blue-400/15"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2">
        {model.logo ? (
          <BrandIcon
            src={model.logo}
            alt=""
            className="size-5 shrink-0 opacity-90"
          />
        ) : (
          <Cpu className="size-5 shrink-0 text-muted-foreground" />
        )}
        <span
          className={cn(
            "min-w-0 truncate font-medium",
            selected ? "text-foreground" : "text-foreground/90",
          )}
        >
          {label}
        </span>
      </div>
      {selected && (
        <Check className="size-4 shrink-0 text-foreground/75" strokeWidth={2} />
      )}
    </CommandItem>
  );
}

function ThinkingMenuRow({
  label,
  hint,
  checked,
  onCheckedChange,
  variant = "thinking",
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onCheckedChange: (v: boolean) => void;
  variant?: "thinking" | "webSearch";
}) {
  const accent =
    variant === "webSearch"
      ? webSearchAccentTextClass
      : thinkingAccentTextClass;
  const Switch =
    variant === "webSearch" ? WebSearchModeSwitch : ThinkingModeSwitch;

  return (
    <div
      className="flex items-center justify-between gap-3 border-b border-border/60 px-3 py-2.5"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <span
        className={cn(
          "text-sm font-medium",
          checked ? accent : "text-foreground",
        )}
        title={hint ?? label}
      >
        {label}
      </span>
      <Switch
        checked={checked}
        onCheckedChange={onCheckedChange}
        aria-label={label}
      />
    </div>
  );
}

export function ModelSelector({
  value,
  onValueChange,
  disabled = false,
  triggerClassName,
  modelStorageKey = "preferredModel",
  thinkingEnabled = false,
  onThinkingChange,
  webSearchEnabled = false,
  onWebSearchChange,
  showModelList = true,
  triggerVariant = "default",
  iconOnlyOnMobile = false,
  enablePickerShortcut = false,
}: ModelSelectorProps) {
  const [open, setOpen] = useState(false);
  const modelSearchRef = useRef<HTMLInputElement>(null);
  const focusSearchOnOpenRef = useRef(false);
  const { t } = useTranslation();
  const { formatShortcut } = useModKey();
  const { availableModels, enabledModels } = useSettings();

  const filteredModels = useMemo(() => {
    return availableModels.filter((m) => enabledModels.includes(m.id));
  }, [availableModels, enabledModels]);

  const platformModels = filteredModels.filter(
    (m) => m.provider === "platform",
  );
  const externalModels = filteredModels.filter(
    (m) => m.provider !== "platform",
  );

  const { modelId: persistedModelId, setModelId } = useModel({
    initialModel: value ?? filteredModels[0]?.id,
    storageKey: modelStorageKey,
    // A controlled picker shares persistence with its owning chat session.
    // Letting both hooks read and write the same key can restore a stale
    // default over the user's selected model during hydration.
    persistToLocalStorage: value === undefined,
  });

  const selectedModel = value ?? persistedModelId;

  const focusModelSearch = useCallback(() => {
    requestAnimationFrame(() => {
      const input = modelSearchRef.current;
      if (!input) return;
      input.focus();
      input.select();
    });
  }, []);

  useEffect(() => {
    if (open && showModelList && focusSearchOnOpenRef.current) {
      focusSearchOnOpenRef.current = false;
      focusModelSearch();
    }
  }, [open, showModelList, focusModelSearch]);

  useEffect(() => {
    if (!enablePickerShortcut || disabled) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) return;
      if (event.key !== "/" && event.code !== "Slash") return;
      event.preventDefault();
      focusSearchOnOpenRef.current = true;
      setOpen(true);
    };

    const onOpenPicker = () => {
      focusSearchOnOpenRef.current = true;
      setOpen(true);
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("open-model-picker", onOpenPicker);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("open-model-picker", onOpenPicker);
    };
  }, [enablePickerShortcut, disabled, focusModelSearch]);

  const handleValueChange = (newValue: string) => {
    if (value === undefined) setModelId(newValue);
    setOpen(false);
    onValueChange?.(newValue);
  };

  const selectedModelObj = availableModels.find((m) => m.id === selectedModel);
  const showThinking = typeof onThinkingChange === "function";
  const showWebSearch = typeof onWebSearchChange === "function";

  const fullModelLabel = selectedModelObj
    ? displayModelName(selectedModelObj.name)
    : t("model.select");

  const triggerLabel = showModelList ? fullModelLabel : t("model.thinkingMenu");

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <IconTooltip
        label={
          enablePickerShortcut
            ? t("shortcut.toggleModel", { shortcut: formatShortcut("/") })
            : triggerLabel
        }
        interactionActive={open}
      >
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            role="combobox"
            aria-expanded={open}
            aria-label={triggerLabel}
            disabled={disabled}
            className={cn(
              "h-9 min-w-0 gap-1.5 rounded-full border-0 bg-transparent px-2.5 font-medium transition-colors hover:bg-muted/70 focus:ring-0 focus-visible:border-transparent focus-visible:bg-muted/70 focus-visible:ring-0 data-[state=open]:bg-muted/60 dark:hover:bg-white/[0.08] dark:data-[state=open]:bg-white/[0.08]",
              triggerVariant === "compact"
                ? "max-w-[min(62vw,14rem)] shrink-0 justify-start sm:max-w-[12rem]"
                : "w-fit max-w-none shrink-0 justify-start",
              iconOnlyOnMobile &&
                "w-fit max-w-fit justify-center gap-1 px-2 sm:w-fit sm:max-w-[12rem] sm:justify-start sm:gap-1.5 sm:px-2.5",
              triggerClassName,
            )}
          >
            <span
              className={cn(
                "flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden",
                iconOnlyOnMobile && "flex-none sm:flex-1",
              )}
            >
              {showModelList && selectedModelObj && (
                <BrandIcon
                  src={selectedModelObj.logo || "/icons/ai.svg"}
                  alt=""
                  className="size-4 shrink-0 opacity-90"
                />
              )}
              {showModelList ? (
                <span
                  className={cn(
                    "min-w-0 truncate text-left text-sm font-medium text-foreground",
                    iconOnlyOnMobile && "hidden sm:inline",
                  )}
                >
                  {fullModelLabel}
                </span>
              ) : (
                <span className="truncate text-left text-sm font-medium text-foreground">
                  {t("model.thinkingMenu")}
                </span>
              )}
            </span>
            <ChevronDown className="size-3.5 shrink-0 text-muted-foreground/60" />
          </Button>
        </DropdownMenuTrigger>
      </IconTooltip>
      <DropdownMenuContent
        className="flex max-h-(--radix-dropdown-menu-content-available-height) w-[min(calc(100vw-1.5rem),300px)] flex-col overflow-hidden rounded-xl border border-border/80 p-0 shadow-lg"
        align="start"
        sideOffset={8}
      >
        {showModelList ? (
          <Command
            className="max-h-full min-h-0 rounded-none bg-popover"
            filter={(value, search, keywords) =>
              scoreCommandMatch(value, search, keywords) / 100
            }
          >
            <CommandInput
              ref={modelSearchRef}
              placeholder={t("model.search")}
              className="h-10 border-0 border-b border-border/50 text-sm"
            />
            {showThinking && onThinkingChange && (
              <ThinkingMenuRow
                label={t("model.thinkingPower")}
                hint={t("model.thinkingHint")}
                checked={thinkingEnabled}
                onCheckedChange={onThinkingChange}
              />
            )}
            {showWebSearch && onWebSearchChange && (
              <ThinkingMenuRow
                variant="webSearch"
                label={t("model.webSearchPower")}
                hint={t("model.webSearchHint")}
                checked={webSearchEnabled}
                onCheckedChange={onWebSearchChange}
              />
            )}
            <CommandList className="min-h-0 max-h-[min(320px,40vh)] flex-1 scrollbar-thin p-1">
              <CommandEmpty className="py-6 text-sm text-muted-foreground">
                {t("model.empty")}
              </CommandEmpty>

              {platformModels.length > 0 && (
                <CommandGroup
                  heading={t("model.platform")}
                  className="px-0.5 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-muted-foreground/70"
                >
                  {platformModels.map((model) => (
                    <ModelListItem
                      key={model.id}
                      model={model}
                      label={displayModelName(model.name)}
                      selected={selectedModel === model.id}
                      onSelect={() => handleValueChange(model.id)}
                    />
                  ))}
                </CommandGroup>
              )}

              {externalModels.length > 0 && (
                <>
                  {platformModels.length > 0 && (
                    <CommandSeparator className="my-1 opacity-50" />
                  )}
                  <CommandGroup
                    heading={t("model.external")}
                    className="px-0.5 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-muted-foreground/70"
                  >
                    {externalModels.map((model) => (
                      <ModelListItem
                        key={model.id}
                        model={model}
                        label={model.name}
                        selected={selectedModel === model.id}
                        onSelect={() => handleValueChange(model.id)}
                      />
                    ))}
                  </CommandGroup>
                </>
              )}
            </CommandList>
          </Command>
        ) : (
          (showThinking || showWebSearch) && (
            <div className="p-1">
              {showThinking && onThinkingChange && (
                <ThinkingMenuRow
                  label={t("model.thinkingPower")}
                  hint={t("model.thinkingHint")}
                  checked={thinkingEnabled}
                  onCheckedChange={onThinkingChange}
                />
              )}
              {showWebSearch && onWebSearchChange && (
                <ThinkingMenuRow
                  variant="webSearch"
                  label={t("model.webSearchPower")}
                  hint={t("model.webSearchHint")}
                  checked={webSearchEnabled}
                  onCheckedChange={onWebSearchChange}
                />
              )}
            </div>
          )
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
