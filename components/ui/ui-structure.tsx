/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

"use client";

import {
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarFooter,
  Sidebar,
} from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { IconTooltip } from "@/components/ui/icon-tooltip";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useExecutionContext } from "@/contexts/execution-context";
import { useSettingsModal } from "@/contexts/settings-modal-context";
import { Execution } from "@/hooks/useExecution";
import {
  Trash as TrashIcon,
  PencilSimple,
  DotsThree,
  NotePencil,
  Waveform,
  GearSix,
  PushPin,
  PushPinSlash,
  MagnifyingGlass,
} from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { usePathname, useRouter } from "next/navigation";
import { useViewMode } from "@/contexts/view-mode-context";
import { useTranslation } from "@/hooks/use-translation";
import { useModKey } from "@/hooks/use-mod-key";
import { flushPendingConversationSaves } from "@/lib/chat/conversation-store";
import { requestNewChat } from "@/lib/chat/new-chat-session";

export const UIStructure = () => {
  const { t } = useTranslation();
  const { formatShortcut } = useModKey();
  const { openSettings } = useSettingsModal();
  const {
    executions,
    loading,
    removeExecution,
    updateExecution,
    togglePinExecution,
  } = useExecutionContext();
  const [openChatMenuId, setOpenChatMenuId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [executionToRename, setExecutionToRename] = useState<Execution | null>(
    null,
  );
  const [executionToDelete, setExecutionToDelete] = useState<Execution | null>(
    null,
  );
  const router = useRouter();

  const pathname = usePathname();
  const currentConversationId = pathname?.includes("/chat/")
    ? pathname.split("/chat/")[1]
    : null;

  const { pinnedExecutions, recentExecutions } = useMemo(() => {
    const unique = [...new Map(executions.map((e) => [e.id, e])).values()];
    const pinned = unique
      .filter((e) => Boolean(e.pinnedAt))
      .sort((a, b) => (b.pinnedAt ?? "").localeCompare(a.pinnedAt ?? ""));
    const recent = unique.filter((e) => !e.pinnedAt);
    return { pinnedExecutions: pinned, recentExecutions: recent };
  }, [executions]);

  const handleDeleteExecution = (executionId: string) => {
    removeExecution(executionId);
    if (executionId === currentConversationId) {
      router.push("/");
    }
    toast.success(t("nav.chatDeleted"));
  };

  const handleTogglePin = (execution: Execution) => {
    const pinned = togglePinExecution(execution.id);
    toast.success(t(pinned ? "nav.chatPinned" : "nav.chatUnpinned"));
  };

  const handleSaveTitle = () => {
    if (!executionToRename) return;
    const title = editTitle.trim();
    if (!title) return;
    updateExecution(executionToRename.id, { title });
    setExecutionToRename(null);
    toast.success(t("nav.titleUpdated"));
  };

  const confirmDeleteExecution = () => {
    if (!executionToDelete) return;
    handleDeleteExecution(executionToDelete.id);
    setExecutionToDelete(null);
  };

  const { setViewMode } = useViewMode();

  const navItemClass =
    "h-8 w-full justify-start gap-2.5 rounded-lg border border-transparent bg-transparent px-2.5 text-[13px] font-medium tracking-[-0.005em] text-sidebar-foreground/85 shadow-none transition-colors hover:bg-sidebar-accent/70 hover:text-sidebar-foreground";

  const renderChatItem = (execution: Execution) => {
    const isActive =
      execution.id === currentConversationId || execution.id === openChatMenuId;
    const isPinned = Boolean(execution.pinnedAt);

    return (
      <SidebarMenuItem key={execution.id} className="group/chat relative">
        <SidebarMenuButton
          className={cn(
            "relative h-8 w-full rounded-lg px-2.5 py-1 pr-8 text-left text-[13px] leading-5 tracking-[-0.005em] transition-colors duration-150",
            isActive
              ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
              : "font-normal text-sidebar-foreground/75 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground",
          )}
          onClick={() => {
            if (execution.id === currentConversationId) return;
            flushPendingConversationSaves();
            if (execution.mode) {
              setViewMode(execution.mode);
            }
            router.push(`/chat/${execution.id}`);
          }}
          onMouseEnter={() => {
            router.prefetch(`/chat/${execution.id}`);
          }}
          onFocus={() => {
            router.prefetch(`/chat/${execution.id}`);
          }}
        >
          <span className="w-full truncate">{execution.title}</span>
        </SidebarMenuButton>
        <DropdownMenu
          open={openChatMenuId === execution.id}
          onOpenChange={(open) => setOpenChatMenuId(open ? execution.id : null)}
        >
          <IconTooltip label={t("nav.chatOptions")} side="right" align="center">
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={t("nav.chatOptions")}
                className={cn(
                  "absolute right-1 top-1/2 z-10 size-6 -translate-y-1/2 rounded-md bg-transparent text-sidebar-foreground/60 shadow-none transition-opacity hover:bg-sidebar-accent hover:text-sidebar-foreground group-hover/chat:opacity-100 group-focus-within/chat:opacity-100 focus-visible:opacity-100",
                  openChatMenuId === execution.id
                    ? "opacity-100"
                    : "opacity-100 md:opacity-0",
                )}
              >
                <DotsThree className="size-4" weight="bold" />
              </Button>
            </DropdownMenuTrigger>
          </IconTooltip>
          <DropdownMenuContent
            side="bottom"
            align="start"
            sideOffset={4}
            className="w-48"
          >
            <DropdownMenuItem onSelect={() => handleTogglePin(execution)}>
              {isPinned ? (
                <PushPinSlash weight="regular" />
              ) : (
                <PushPin weight="regular" />
              )}
              {t(isPinned ? "nav.unpinChat" : "nav.pinChat")}
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => {
                setEditTitle(execution.title);
                setExecutionToRename(execution);
              }}
            >
              <PencilSimple weight="regular" />
              {t("nav.editChat")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => setExecutionToDelete(execution)}
            >
              <TrashIcon weight="regular" />
              {t("nav.deleteChat")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    );
  };

  return (
    <Sidebar className="border-r border-sidebar-border/40 bg-sidebar">
      <SidebarHeader className="shrink-0 gap-1.5 px-2 pb-2 pt-2.5">
        <div className="flex h-8 w-full items-center justify-between px-2">
          <button
            type="button"
            aria-label="AiBoT home"
            className="cursor-pointer transition-opacity hover:opacity-80"
            onClick={() => {
              requestNewChat();
              if (pathname !== "/") {
                router.push("/");
              }
            }}
          >
            <h1 className="text-[17px] font-semibold leading-none tracking-tight text-foreground">
              Ai<span className="text-primary">BoT</span>
            </h1>
          </button>

          <IconTooltip
            label={`${t("header.searchCommands")} (${formatShortcut("K")})`}
            side="bottom"
            align="end"
          >
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={t("header.searchCommands")}
              className="size-7 rounded-md text-sidebar-foreground/65 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
              onClick={() =>
                window.dispatchEvent(new Event("open-command-palette"))
              }
            >
              <MagnifyingGlass className="size-4" weight="regular" />
            </Button>
          </IconTooltip>
        </div>

        <div className="flex w-full flex-col gap-0.5">
          <Button
            variant="ghost"
            onClick={(e) => {
              e.preventDefault();
              requestNewChat();
              if (pathname !== "/") {
                router.push("/");
              }
            }}
            onMouseEnter={() => router.prefetch("/")}
            className={navItemClass}
          >
            <span className="flex size-4 shrink-0 items-center justify-center">
              <NotePencil className="size-4" weight="regular" />
            </span>
            {t("nav.newChat")}
          </Button>

          <Button
            variant="ghost"
            className={cn(
              navItemClass,
              pathname?.startsWith("/voice") &&
                "bg-sidebar-accent text-sidebar-accent-foreground",
            )}
            onClick={() => router.push("/voice")}
          >
            <span className="flex size-4 shrink-0 items-center justify-center">
              <Waveform className="size-4" weight="regular" />
            </span>
            {t("nav.voice")}
          </Button>

          <Button
            variant="ghost"
            className={navItemClass}
            onClick={() => openSettings()}
          >
            <span className="flex size-4 shrink-0 items-center justify-center">
              <GearSix className="size-4" weight="regular" />
            </span>
            {t("header.settings")}
          </Button>
        </div>
      </SidebarHeader>

      <SidebarContent className="min-h-0 w-full flex-1 overflow-y-auto overscroll-contain">
        {loading ? (
          <SidebarGroup className="p-0">
            <SidebarGroupContent className="px-2 py-1.5">
              <SidebarMenu className="w-full gap-0.5 p-0">
                {Array.from({ length: 5 }).map((_, i) => (
                  <SidebarMenuItem key={i}>
                    <div
                      className="h-8 w-full animate-pulse rounded-lg bg-muted/70"
                      aria-hidden
                    />
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ) : (
          <>
            {pinnedExecutions.length > 0 && (
              <SidebarGroup className="p-0">
                <SidebarGroupContent className="px-2 pb-1 pt-2">
                  <SidebarGroupLabel className="h-6 px-2.5 text-[11px] font-medium tracking-wide text-sidebar-foreground/45">
                    {t("nav.pinnedChats")}
                  </SidebarGroupLabel>
                  <SidebarMenu className="w-full gap-0.5 p-0">
                    {pinnedExecutions.map(renderChatItem)}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            )}

            <SidebarGroup className="p-0">
              <SidebarGroupContent className="px-2 pb-2 pt-2">
                <SidebarGroupLabel className="h-6 px-2.5 text-[11px] font-medium tracking-wide text-sidebar-foreground/45">
                  {t("nav.recentChats")}
                </SidebarGroupLabel>
                {recentExecutions.length > 0 ? (
                  <SidebarMenu className="w-full gap-0.5 p-0">
                    {recentExecutions.map(renderChatItem)}
                  </SidebarMenu>
                ) : pinnedExecutions.length === 0 ? (
                  <p className="px-2.5 py-2 text-[12px] text-sidebar-foreground/40">
                    {t("nav.emptyChats")}
                  </p>
                ) : null}
              </SidebarGroupContent>
            </SidebarGroup>
          </>
        )}
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border/40 px-3 py-2.5">
        <div className="w-full text-center">
          <p className="text-[11px] font-normal text-sidebar-foreground/45">
            {t("nav.madeBy").includes("Suryanshu Nabheet") ? (
              <>
                {t("nav.madeBy").split("Suryanshu Nabheet")[0]}
                <a
                  href="https://github.com/Suryanshu-Nabheet"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-sidebar-foreground/65 transition-colors hover:text-sidebar-foreground hover:underline"
                >
                  Suryanshu Nabheet
                </a>
                {t("nav.madeBy").split("Suryanshu Nabheet")[1] || ""}
              </>
            ) : (
              t("nav.madeBy")
            )}
          </p>
        </div>
      </SidebarFooter>

      <Dialog
        open={executionToRename !== null}
        onOpenChange={(open) => {
          if (!open) setExecutionToRename(null);
        }}
      >
        <DialogContent className="max-w-md gap-5 border-border/80 bg-popover p-6">
          <DialogHeader className="gap-2 text-left">
            <DialogTitle className="text-xl">{t("nav.editChat")}</DialogTitle>
            <DialogDescription className="text-base leading-relaxed">
              {t("nav.renameDialogDescription", {
                chatTitle: executionToRename?.title ?? "",
              })}
            </DialogDescription>
          </DialogHeader>
          <input
            autoFocus
            type="text"
            value={editTitle}
            onChange={(event) => setEditTitle(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && editTitle.trim()) {
                event.preventDefault();
                handleSaveTitle();
              }
            }}
            aria-label={t("nav.editChat")}
            className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <DialogFooter className="flex-row justify-end gap-2 sm:flex-row">
            <Button
              type="button"
              variant="outline"
              onClick={() => setExecutionToRename(null)}
            >
              {t("nav.cancel")}
            </Button>
            <Button
              type="button"
              onClick={handleSaveTitle}
              disabled={!editTitle.trim()}
            >
              {t("nav.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={executionToDelete !== null}
        onOpenChange={(open) => {
          if (!open) setExecutionToDelete(null);
        }}
      >
        <DialogContent className="max-w-md gap-5 border-border/80 bg-popover p-6">
          <DialogHeader className="gap-2 text-left">
            <DialogTitle className="text-xl">
              {t("nav.confirmDeleteTitle")}
            </DialogTitle>
            <DialogDescription className="text-base leading-relaxed">
              {t("nav.confirmDeleteDescription", {
                chatTitle: executionToDelete?.title ?? "",
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-row justify-end gap-2 sm:flex-row">
            <Button
              type="button"
              variant="outline"
              onClick={() => setExecutionToDelete(null)}
            >
              {t("nav.cancel")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={confirmDeleteExecution}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {t("nav.deleteChat")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Sidebar>
  );
};
