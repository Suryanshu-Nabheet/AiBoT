/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

export const en = {
  // Settings shell
  "settings.title": "Settings",
  "settings.subtitle": "Preferences",
  "settings.breadcrumb": "SETTINGS /",
  "settings.section.general": "General",
  "settings.section.models": "Model Preferences",
  "settings.section.apiKeys": "API Keys",
  "settings.section.localLlm": "Local Models",
  "settings.section.about": "About AiBoT",
  "settings.footer.edition": "Edition",
  "general.group.preferences": "Preferences",
  "general.group.alerts": "Alerts",
  "general.group.privacy": "Privacy & context",

  // General
  "general.title": "General",
  "general.subtitle": "Language, appearance, and notifications.",
  "general.language.title": "Display Language",
  "general.language.desc":
    "The language used for the interface and AI replies.",
  "general.notifications.title": "Desktop Notifications",
  "general.notifications.desc": "Get alerted when AI finishes long responses.",
  "general.notifications.enabled": "Desktop notifications enabled",
  "general.notifications.denied":
    "Notification permission was denied in your browser",
  "general.notifications.unsupported":
    "Desktop notifications are not supported in this browser",
  "general.notifications.disabled": "Desktop notifications turned off",
  "general.theme.title": "Appearance",
  "general.theme.desc": "Choose light, dark, or follow your system preference.",
  "general.theme.system": "System",
  "general.theme.light": "Light",
  "general.theme.dark": "Dark",
  "general.sound.title": "Completion Sound",
  "general.sound.desc":
    "Play a short chime when a long response finishes (tab must be audible).",
  "general.memory.title": "Cross-chat memory",
  "general.memory.desc":
    "Reuse relevant snippets from up to 24 chats for 180 days. Stored only in this browser; turn off to stop saving and using shared context.",
  "general.memory.saved": "Saved on this device",
  "general.memory.summary": "{chats} chats · {messages} user messages",
  "general.memory.inspect": "Inspect saved memory",
  "general.memory.hide": "Hide saved memory",
  "general.memory.untitled": "Untitled chat",
  "general.memory.clearTitle": "Delete saved memory",
  "general.memory.clearDesc":
    "Remove saved cross-chat context from this browser.",
  "general.memory.clear": "Clear saved memory",
  "general.memory.confirmClear":
    "Clear saved cross-chat memory from this browser? Existing chat histories will remain.",
  "general.memory.cleared": "Saved cross-chat memory cleared.",
  "general.guidance.title": "Memories & rules",
  "general.guidance.description":
    "Give AiBoT durable context about you and preferences for future replies. Saved only in this browser and included only when enabled.",
  "general.guidance.enabled": "Use memories and rules in chats",
  "general.guidance.enabledDescription":
    "When off, saved entries stay here but are not sent with chat requests.",
  "general.guidance.memories": "About me",
  "general.guidance.rules": "How AiBoT should respond",
  "general.guidance.entryCount": "{count} of {max}",
  "general.guidance.memoryPlaceholder":
    "For example: I am a product designer working on a climate app.",
  "general.guidance.rulePlaceholder":
    "For example: Prefer concise answers with a short summary first.",
  "general.guidance.add": "Add {title}",
  "general.guidance.editLabel": "Edit {title}",
  "general.guidance.removeLabel": "Remove {title}",
  "general.guidance.draftLabel": "New {title}",
  "general.guidance.save": "Save",
  "general.guidance.cancel": "Cancel",
  "general.guidance.empty": "No {title} saved yet.",
  "general.guidance.limit":
    "Limit reached ({max} entries). Remove an entry before adding another.",
  "general.guidance.confirmRemove": "Remove this saved item?",
  "general.guidance.saved": "Personalization saved.",
  "general.guidance.saveFailed": "Could not save personalization.",
  "general.guidance.commandAdded": "AiBoT saved that {kind} to your profile.",
  "general.guidance.commandUpdated": "AiBoT updated your saved {kind}.",
  "general.guidance.commandRemoved":
    "AiBoT removed {count} saved {kind} item(s).",
  "general.guidance.commandFailed":
    "That profile change could not be saved. Manage it in Settings.",

  // Models
  "models.title": "Model Preferences",
  "models.subtitle": "Enable or disable models to clean up your chat selector.",
  "models.platform": "AiBoT Platform Models",
  "models.platformOptimized": "Platform Optimized",
  "models.voiceMode": "Voice mode",
  "models.voiceMode.desc":
    "Default model for Voice mode. Uses the same API keys as chat.",
  "models.voice": "Voice",
  "models.voice.desc": "Voice conversation model",
  "models.external": "External Provider Models",
  "models.externalDesc": "Models unlocked via your custom API configurations.",
  "models.ecosystem": "Ecosystem",
  "models.unlock.title": "Unlock Provider Models",
  "models.unlock.desc":
    "Add your API keys in the API Keys section to automatically reveal models from OpenAI, Anthropic, and more.",
  "models.unlock.link": "API Keys",

  // API Keys
  "apiKeys.title": "API Keys",
  "apiKeys.subtitle":
    "Use your own keys to access specialized models or increase limits.",
  "apiKeys.enterKey": "Enter your {provider} secret key.",
  "apiKeys.active": "Active",
  "apiKeys.verify": "Verify & Save",
  "apiKeys.checking": "Checking...",
  "apiKeys.verified": "{provider} key verified and saved!",
  "apiKeys.invalid": "Invalid {provider} key.",
  "apiKeys.storage.title": "Stored Locally in This Browser",
  "apiKeys.storage.desc":
    "Your API keys stay on this device in local storage. They are sent only to the matching provider when you chat — never to AiBoT servers for storage.",

  // Local Models
  "localLlm.title": "Local Models (Ollama)",
  "localLlm.subtitle":
    "Access open-weights model families directly on your own local device.",
  "localLlm.endpoint": "Ollama Server URL",
  "localLlm.hint":
    "Ensure Ollama is running on your machine. On macOS/Windows, make sure the Ollama application is active in the menu bar.",
  "localLlm.autoDetect": "Auto Detect",
  "localLlm.scanning": "Scanning Device...",
  "localLlm.refresh": "Refresh Scan",
  "localLlm.discovered": "Discovered Local Models ({count})",
  "localLlm.empty.title": "No Local Models Detected",
  "localLlm.empty.desc":
    "Make sure Ollama is active on your device. Click Auto Detect to scan your local setup and immediately populate available local models.",
  "localLlm.privacy.title": "100% Privacy & Zero Limits",
  "localLlm.privacy.desc":
    "Local execution is handled direct-to-device. Your prompts and code sessions never leave your local machine, and you enjoy zero API usage fees or latency thresholds.",
  "localLlm.status.connected": "Connected",
  "localLlm.status.disconnected": "Not connected",
  "localLlm.status.unknown": "Not scanned yet",
  "localLlm.scan.success":
    "Success! Detected and auto-enabled {count} local Ollama models.",
  "localLlm.scan.empty":
    "Connected to Ollama, but no models were found. Try pulling a model first (e.g. `ollama run llama3`).",
  "localLlm.scan.loopback":
    "Success! Connected to local Ollama via 127.0.0.1 loopback.",
  "localLlm.scan.fail":
    "Could not connect to Ollama. Production secure connections require CORS setup. Read troubleshooting steps below.",
  "localLlm.diagnostics.title": "Connection Help",
  "localLlm.diagnostics.desc":
    "Websites need permission (CORS) to connect to Ollama running on your computer (http://localhost:11434).",
  "localLlm.diagnostics.os": "Select Operating System",
  "localLlm.diagnostics.hide": "Hide Diagnostics",
  "localLlm.diagnostics.retry": "Retry Connection Scan",
  "localLlm.copied": "Command copied!",

  // About
  "about.tagline": "Autonomous Orchestration",
  "about.version": "Version {version}",
  "about.edition": "Community Core",
  "about.developer": "The Developer",
  "about.developer.bio":
    "A software architect and AI engineer focused on building accessible AI systems and high-performance intelligent tools.",
  "about.stack": "Technical Stack",
  "about.foundation": "Architectural Foundation",
  "about.feature.orchestration.title": "Intelligent Model Orchestration",
  "about.feature.orchestration.desc":
    "State-of-the-art routing engine that dynamically switches between frontier LLMs based on task complexity and performance metrics.",
  "about.feature.research.title": "Research-Grade Document Intelligence",
  "about.feature.research.desc":
    "Deep synthesis and multi-format data extraction capable of processing massive datasets for comprehensive, cross-referenced research insights.",
  "about.feature.voice.title": "Voice Conversations",
  "about.feature.voice.desc":
    "Speak naturally with AI and hear responses aloud, using the same models and provider settings as chat.",

  // Notifications
  "notify.complete.title": "AiBoT finished responding",
  "notify.complete.body": "Your long reasoning task is ready.",
  "notify.thinking.title": "Deep reasoning complete",
  "notify.thinking.body": "AiBoT finished thinking and has an answer ready.",

  // Nav / sidebar
  "nav.search.placeholder": "Search chats...",
  "nav.newChat": "New Chat",
  "nav.pinnedChats": "Pinned",
  "nav.recentChats": "Recent",
  "nav.emptyChats": "No chats yet",
  "nav.pinChat": "Pin chat",
  "nav.unpinChat": "Unpin chat",
  "nav.chatPinned": "Chat pinned",
  "nav.chatUnpinned": "Chat unpinned",
  "nav.voice": "Voice",
  "nav.madeBy": "Made by Suryanshu Nabheet",
  "nav.toggleSidebar": "Toggle Sidebar",
  "nav.chatDeleted": "Chat deleted",
  "nav.editChat": "Rename chat",
  "nav.deleteChat": "Delete chat",
  "nav.chatOptions": "Chat options",
  "nav.confirmDeleteTitle": "Delete chat?",
  "nav.confirmDeleteDescription":
    "This will permanently delete {chatTitle}. This can't be undone.",
  "nav.renameDialogDescription": "Choose a new name for {chatTitle}.",
  "nav.cancel": "Cancel",
  "nav.save": "Save",
  "nav.titleUpdated": "Title updated",

  // Header / mode switcher
  "header.settings": "Settings",
  "header.architecture": "Layout",
  "header.directChat": "Direct Chat",
  "header.arenaMode": "Arena Mode",
  "header.appSettings": "App Settings",
  "header.searchCommands": "Search & commands",

  // Command palette (⌘K)
  "command.title": "Command Palette",
  "command.description": "Search chats, settings, themes, and quick actions",
  "command.placeholder": "Type a command or search...",
  "command.empty": "No matching commands or chats.",
  "command.group.actions": "Actions",
  "command.group.appearance": "Appearance",
  "command.group.layout": "Layout",
  "command.group.settings": "Settings",
  "command.group.navigate": "Navigate",
  "command.group.system": "System",
  "command.group.history": "Recent chats",
  "command.newChat": "New Chat",
  "command.voiceMode": "Voice Mode",
  "command.selectModel": "Select Model",
  "command.toggleSidebar": "Toggle Sidebar",
  "command.layout.direct": "Direct Chat",
  "command.layout.arena": "Arena Mode (Compare Models)",
  "command.theme.light": "Light Mode",
  "command.theme.dark": "Dark Mode",
  "command.theme.system": "System Theme",
  "command.settings.general": "General Settings",
  "command.settings.models": "Model Preferences",
  "command.settings.apiKeys": "API Keys",
  "command.settings.localModels": "Local Models (Ollama)",
  "command.settings.about": "About AiBoT",
  "command.footer.hint": "↑↓ navigate · ↵ select · esc close",
  "command.footer.shortcuts":
    "{palette} Commands · {sidebar} Sidebar · {models} Models",

  // Chat
  "chat.welcome.greeting": "What can I help you with today?",
  "chat.defaultTitle": "New Chat",
  "chat.message.copy": "Copy message",
  "chat.message.downloadPdf": "Download as PDF",
  "chat.message.documentAnalysis": "Document analysis",
  "chat.message.listen": "Listen to response",
  "chat.message.stopListening": "Stop listening",
  "chat.thinking.label": "Thinking",
  "chat.thinking.promptLabel":
    "This request may benefit from deeper reasoning.",
  "chat.thinking.enableAction": "Enable Thinking",
  "chat.thinking.continueWithoutAction": "Continue without",
  "chat.thinking.inProgress": "Thinking…",
  "chat.webSearch.label": "Web search",
  "chat.webSearch.sources": "Sources",
  "chat.webSearch.showMore": "Show {count} more",
  "chat.webSearch.showLess": "Show less",
  "chat.webSearch.offTitle": "Web search is turned off",
  "chat.webSearch.offDescription":
    "This question asked for web search or live information, but Web Search is currently off.",
  "chat.webSearch.turnOnAndSearch": "Turn on Web Search & Search Now",
  "chat.webSearch.searchingProgress": "Searching web...",
  "chat.webSearch.proactiveHint": "Web search is off. Click to turn on.",
  "chat.webSearch.promptLabel": "Web search requested",
  "chat.webSearch.searchAction": "Search Web",
  "chat.webSearch.skipAction": "Skip",
  "chat.webSearch.proceedingIn": "proceeding in {count}s...",
  "chat.webSearch.retryTooltip": "Search the live web for this request",
  "chat.diagram.building": "Building diagram…",
  "chat.diagram.checking": "Checking diagram syntax…",
  "chat.diagram.failed": "Could not generate diagram.",
  "chat.status.thinking": "AiBoT is thinking...",
  "chat.status.searching": "Searching the web...",
  "chat.status.searchingSources": "Gathering sources...",
  "chat.status.generating": "AiBoT is generating...",
  "chat.status.connecting": "Thinking…",
  "chat.status.reasoningQuery": "Reasoning about the query...",
  "chat.status.analyzing": "Analyzing context...",
  "chat.status.synthesizing": "Synthesizing insights...",
  "chat.status.crafting": "Crafting the response...",
  "chat.status.writing": "Writing the answer...",
  "chat.status.polishing": "Polishing the output...",

  // Composer
  "composer.placeholder": "Message AiBoT...",
  "composer.placeholder.followup": "Send follow-up",
  "composer.placeholder.listening": "Listening...",
  "composer.placeholder.arena": "Message both models...",
  "composer.attach": "Attach files",
  "composer.files.processing": "Preparing files...",
  "composer.removeAttachment": "Remove {name}",
  "composer.voice": "Voice input",
  "composer.voice.stop": "Stop voice input",
  "composer.voice.modifierHint":
    "Hold ⌘ on Mac or Ctrl elsewhere and click to dictate",
  "composer.thinking": "Thinking mode",

  "shortcut.toggleSidebar": "Toggle sidebar ({shortcut})",
  "shortcut.toggleModel": "Search models ({shortcut})",
  "composer.send": "Send message",
  "composer.stop": "Stop generating",
  "composer.queue.title": "Queued messages",
  "composer.queue.add": "Add to queue",
  "composer.queue.remove": "Remove queued prompt",
  "composer.sendNow": "Send now",
  "composer.stopSpeaking": "Stop speaking",

  // Model selector
  "model.select": "Select model",
  "model.search": "Search models...",
  "model.empty": "No model found.",
  "model.platform": "Platform Models",
  "model.external": "External Models",
  "model.thinkingPower": "Thinking mode",
  "model.thinkingHint":
    "Extra time to process and structure the answer before replying.",
  "model.thinkingMenu": "Options",
  "model.thinkingShort": "Think",
  "model.thinkingOffShort": "Fast",
  "model.webSearchPower": "Web search",
  "model.webSearchHint":
    "Search the web before replying for fresher facts and sources.",

  // Toasts
  "toast.pdf.success": "PDF downloaded successfully!",
  "toast.pdf.fail": "Failed to generate PDF",
  "toast.speech.unsupported":
    "Speech recognition is not supported in this browser.",
  "toast.speech.playbackUnsupported":
    "Speech playback is not supported in this browser.",
  "toast.speech.playbackFail": "Speech playback failed.",
  "toast.speech.listening": "Listening...",
  "toast.file.extracted": "Uploaded file: {name}",
  "toast.file.readFail": "Failed to read {name}",
  "toast.file.extractFail":
    "Could not extract text from {name}. Try another format.",
  "toast.file.attached": "Attached {count} file(s)",
  "toast.file.videoFrames": "Captured {count} frames from {name}",
  "toast.clipboard": "Copied to clipboard",

  // Errors
  "errors.connectionInterrupted":
    "**Connection Error:** The stream was interrupted. Please try again.",
  "errors.network": "**Network Error**: {message}",
  "errors.http": "**Error {status}**: {detail}",
  "errors.noApiKey":
    "No API key available. Add a provider key in Settings or configure OPENROUTER_API_KEY.",
  "errors.chat.title.rateLimit": "Rate limit",
  "errors.chat.title.byokKeyRequired": "API key required",
  "errors.chat.title.byokInvalidKey": "Invalid API key",
  "errors.chat.title.invalidModel": "Model unavailable",
  "errors.chat.title.platformUnavailable": "Temporarily unavailable",
  "errors.chat.title.validation": "Couldn't send",
  "errors.chat.title.upstream": "Provider error",
  "errors.chat.title.ollama": "Ollama unreachable",
  "errors.chat.title.network": "Connection lost",
  "errors.chat.title.generic": "Something went wrong",
  "errors.chat.body.rateLimit":
    "Too many requests—wait a moment, then try again or switch models.",
  "errors.chat.body.byokKeyRequired":
    "Add your provider API key in Settings to use this model.",
  "errors.chat.body.byokInvalidKey":
    "Your API key was rejected. Update it in Settings and try again.",
  "errors.chat.body.invalidModel":
    "This model isn't available on your provider. Choose another model.",
  "errors.chat.body.platformUnavailable":
    "This hosted model isn't available right now. Try another model or check back later.",
  "errors.chat.body.validation":
    "This message couldn't be sent. Try a different model or a new chat.",
  "errors.chat.body.upstream":
    "The model provider had an issue. Try again shortly or switch models.",
  "errors.chat.body.ollama":
    "Couldn't reach Ollama—confirm it's running and your URL in Settings is correct.",
  "errors.chat.body.network":
    "The connection dropped before the reply finished. Send again when you're back online.",
  "errors.chat.body.generic": "Something went wrong. Please try again.",
  "errors.chat.action.settings": "Open API Keys",
  "errors.chat.alternatives": "Try another model",

  // Voice
  "voice.clickToSpeak": "Click to speak",
  "voice.listening": "Listening...",
  "voice.speaking": "Speaking...",
  "voice.ready": "AI Ready",
  "voice.aria.start": "Start voice input",
  "voice.aria.stop": "Stop voice input",

  // Voice
  "voice.transcript": "Transcript",
  "voice.toggleTranscript": "Toggle transcript",

  // Overlay
  // 404
  "notFound.title": "Lost in the digital void",
  "notFound.body": "This page does not exist or has been moved.",
  "notFound.home": "Back Home",
  "notFound.chat": "Start Chat",
} as const;

export type TranslationKey = keyof typeof en;
export type EnDictionary = Record<TranslationKey, string>;
