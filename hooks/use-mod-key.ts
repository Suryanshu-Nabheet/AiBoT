/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2027 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

"use client";

import { useCallback, useEffect, useState } from "react";

export function useModKey() {
  const [isApple, setIsApple] = useState(true);

  useEffect(() => {
    const platform =
      typeof navigator !== "undefined"
        ? navigator.platform || navigator.userAgent
        : "";
    setIsApple(/Mac|iPhone|iPad|iPod/i.test(platform));
  }, []);

  const formatShortcut = useCallback(
    (key: string) => (isApple ? `⌘${key}` : `Ctrl+${key}`),
    [isApple],
  );

  return {
    isApple,
    modKey: isApple ? "⌘" : "Ctrl",
    formatShortcut,
  };
}
