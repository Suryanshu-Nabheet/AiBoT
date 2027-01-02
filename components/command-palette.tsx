/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2027 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { requestNewChat } from "@/lib/chat/new-chat-session";
import { useTheme } from "@/components/theme-provider";
import {
  Check,
  Columns2,
  Cpu,
  HardDrive,
  Info,
  KeyRound,
  MessageSquare,
  Mic,
  Monitor,
  Moon,
  PanelLeft,
  Plus,
  Settings,
  Sun,
} from "lucide-react";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import { useSidebar } from "@/components/ui/sidebar";
import { useExecutionContext } from "@/contexts/execution-context";
import { useViewMode } from "@/contexts/view-mode-context";
import { useSettingsModal } from "@/contexts/settings-modal-context";
import { useTranslation } from "@/hooks/use-translation";
import { useModKey } from "@/hooks/use-mod-key";
import {
  COMMAND_PALETTE_ENTRIES,
  rankCommandEntries,
  scoreCommandMatch,
  type CommandActionId,
  type CommandGroupId,
  type CommandPaletteEntry,
} from "@/lib/command-palette/catalog";
import type { ViewMode } from "@/components/home/settings-toggle";

const HISTORY_LIMIT = 20;

const ENTRY_ICONS: Record<CommandActionId, typeof Plus> = {
  "new-chat": Plus,
  "voice-mode": Mic,
  "select-model": Cpu,
  "toggle-sidebar": PanelLeft,
  "theme-light": Sun,
  "theme-dark": Moon,
  "theme-system": Monitor,
  "layout-direct": MessageSquare,
  "layout-arena": Columns2,
  "settings-general": Settings,
  "settings-models": Cpu,
  "settings-api-keys": KeyRound,
  "settings-local-models": HardDrive,
  "settings-about": Info,
};

const GROUP_HEADINGS: Record<
  CommandGroupId,
  | "command.group.actions"
  | "command.group.appearance"
  | "command.group.layout"
  | "command.group.settings"
> = {
  actions: "command.group.actions",
  appearance: "command.group.appearance",
  layout: "command.group.layout",
  settings: "command.group.settings",
};

const GROUP_ORDER: CommandGroupId[] = [
  "actions",
  "appearance",
  "layout",
  "settings",
];

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedValue, setSelectedValue] = useState("");
  const router = useRouter();
  const pathname = usePathname();
  const { t } = useTranslation();
  const { formatShortcut } = useModKey();
  const { toggleSidebar } = useSidebar();
  const { executions } = useExecutionContext();
  const { viewMode, setViewMode } = useViewMode();
  const { openSettings } = useSettingsModal();
  const { theme, setTheme } = useTheme();

  const isChatRoute = pathname === "/" || pathname?.startsWith("/chat/");
  const isSearching = search.trim().length > 0;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k") return;
      if (!(event.metaKey || event.ctrlKey)) return;
      event.preventDefault();
      setOpen((prev) => !prev);
    };

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const openPalette = () => setOpen(true);
    window.addEventListener("open-command-palette", openPalette);
    return () =>
      window.removeEventListener("open-command-palette", openPalette);
  }, []);

  useEffect(() => {
    if (!open) {
      setSearch("");
      setSelectedValue("");
    }
  }, [open]);

  const recentChats = useMemo(() => {
    const unique = [...new Map(executions.map((e) => [e.id, e])).values()];
    return unique.slice(0, HISTORY_LIMIT);
  }, [executions]);

  const visibleEntries = useMemo(
    () =>
      COMMAND_PALETTE_ENTRIES.filter(
        (entry) => entry.id !== "select-model" || isChatRoute,
      ),
    [isChatRoute],
  );

  const groupedEntries = useMemo(
    () =>
      GROUP_ORDER.map((group) => ({
        id: group,
        entries: visibleEntries.filter((entry) => entry.group === group),
      })).filter((group) => group.entries.length > 0),
    [visibleEntries],
  );

  const rankedEntries = useMemo(() => {
    if (!isSearching) return [];
    return rankCommandEntries(visibleEntries, search, (entry) =>
      t(entry.labelKey),
    );
  }, [isSearching, visibleEntries, search, t]);

  const matchedChats = useMemo(() => {
    if (!isSearching) return recentChats;
    return recentChats
      .map((chat, index) => ({
        chat,
        index,
        score: scoreCommandMatch(chat.title, search),
      }))
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score || a.index - b.index)
      .map((item) => item.chat);
  }, [isSearching, recentChats, search]);

  const firstVisibleValue = useMemo(() => {
    if (isSearching) {
      if (rankedEntries.length > 0) return rankedEntries[0].id;
      if (matchedChats.length > 0) return `chat:${matchedChats[0].id}`;
      return "";
    }
    if (groupedEntries.length > 0) return groupedEntries[0].entries[0].id;
    if (recentChats.length > 0) return `chat:${recentChats[0].id}`;
    return "";
  }, [isSearching, rankedEntries, matchedChats, groupedEntries, recentChats]);

  useEffect(() => {
    if (open) {
      setSelectedValue(firstVisibleValue);
    }
  }, [open, search, firstVisibleValue]);

  const run = (action: () => void) => {
    setOpen(false);
    action();
  };

  const switchLayout = (mode: ViewMode) => {
    run(() => {
      if (
        typeof window !== "undefined" &&
        window.location.pathname.startsWith("/chat/")
      ) {
        setViewMode(mode);
        router.push("/");
        return;
      }
      setViewMode(mode);
    });
  };

  const openChat = (id: string, mode?: "direct" | "side-by-side") => {
    run(() => {
      if (mode) setViewMode(mode);
      router.push(`/chat/${id}`);
    });
  };

  const isActiveEntry = (id: CommandActionId): boolean => {
    const activeTheme = theme || "system";
    if (id === "theme-light") return activeTheme === "light";
    if (id === "theme-dark") return activeTheme === "dark";
    if (id === "theme-system") return activeTheme === "system";
    if (id === "layout-direct") return viewMode === "direct";
    if (id === "layout-arena") return viewMode === "side-by-side";
    return false;
  };

  const executeEntry = (entry: CommandPaletteEntry) => {
    switch (entry.id) {
      case "new-chat":
        run(() => {
          requestNewChat();
          if (pathname !== "/") {
            router.push("/");
          }
        });
        return;
      case "voice-mode":
        run(() => {
          if (pathname !== "/voice") {
            router.push("/voice");
          }
        });
        return;
      case "select-model":
        run(() => {
          requestAnimationFrame(() => {
            window.dispatchEvent(new Event("open-model-picker"));
          });
        });
        return;
      case "toggle-sidebar":
        run(() => {
          toggleSidebar();
        });
        return;
      case "theme-light":
        run(() => setTheme("light"));
        return;
      case "theme-dark":
        run(() => setTheme("dark"));
        return;
      case "theme-system":
        run(() => setTheme("system"));
        return;
      case "layout-direct":
        switchLayout("direct");
        return;
      case "layout-arena":
        switchLayout("side-by-side");
        return;
      default:
        if (entry.settingsSection) {
          const section = entry.settingsSection;
          run(() => openSettings(section));
        }
    }
  };

  const renderCommandItem = (entry: CommandPaletteEntry) => {
    const Icon = ENTRY_ICONS[entry.id];
    const label = t(entry.labelKey);
    const active = isActiveEntry(entry.id);
    return (
      <CommandItem
        key={entry.id}
        value={entry.id}
        onSelect={() => executeEntry(entry)}
      >
        <Icon />
        <span className="truncate">{label}</span>
        {active ? (
          <Check className="ml-auto text-primary" aria-label="Active" />
        ) : entry.shortcutKey ? (
          <CommandShortcut>{formatShortcut(entry.shortcutKey)}</CommandShortcut>
        ) : null}
      </CommandItem>
    );
  };

  const hasResults = isSearching
    ? rankedEntries.length > 0 || matchedChats.length > 0
    : groupedEntries.length > 0 || recentChats.length > 0;

  return (
    <CommandDialog
      open={open}
      onOpenChange={setOpen}
      title={t("command.title")}
      description={t("command.description")}
    >
      <Command
        shouldFilter={false}
        value={selectedValue}
        onValueChange={setSelectedValue}
        loop
        className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group]]:px-2 [&_[cmdk-group]:not([hidden])_~[cmdk-group]]:pt-0 [&_[cmdk-item]]:px-2 [&_[cmdk-item]_svg]:h-4 [&_[cmdk-item]_svg]:w-4"
      >
        <CommandInput
          value={search}
          onValueChange={setSearch}
          placeholder={t("command.placeholder")}
        />
        <CommandList>
          {!hasResults && <CommandEmpty>{t("command.empty")}</CommandEmpty>}

          {isSearching ? (
            <>
              {rankedEntries.length > 0 && (
                <CommandGroup heading={t("command.group.actions")}>
                  {rankedEntries.map(renderCommandItem)}
                </CommandGroup>
              )}
              {rankedEntries.length > 0 && matchedChats.length > 0 && (
                <CommandSeparator />
              )}
              {matchedChats.length > 0 && (
                <CommandGroup heading={t("command.group.history")}>
                  {matchedChats.map((chat) => (
                    <CommandItem
                      key={chat.id}
                      value={`chat:${chat.id}`}
                      onSelect={() => openChat(chat.id, chat.mode)}
                    >
                      <MessageSquare />
                      <span className="truncate">{chat.title}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}
            </>
          ) : (
            <>
              {groupedEntries.map((group, groupIndex) => (
                <Fragment key={group.id}>
                  {groupIndex > 0 && <CommandSeparator />}
                  <CommandGroup heading={t(GROUP_HEADINGS[group.id])}>
                    {group.entries.map(renderCommandItem)}
                  </CommandGroup>
                </Fragment>
              ))}

              {recentChats.length > 0 && (
                <>
                  <CommandSeparator />
                  <CommandGroup heading={t("command.group.history")}>
                    {recentChats.map((chat) => (
                      <CommandItem
                        key={chat.id}
                        value={`chat:${chat.id}`}
                        onSelect={() => openChat(chat.id, chat.mode)}
                      >
                        <MessageSquare />
                        <span className="truncate">{chat.title}</span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </>
              )}
            </>
          )}
        </CommandList>

        <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t px-3 py-2 text-[10px] tracking-wide">
          <span>{t("command.footer.hint")}</span>
          <span className="font-medium">
            {t("command.footer.shortcuts", {
              palette: formatShortcut("K"),
              sidebar: formatShortcut("B"),
              models: formatShortcut("/"),
            })}
          </span>
        </div>
      </Command>
    </CommandDialog>
  );
}
