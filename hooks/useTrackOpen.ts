"use client";

import { useEffect, useRef } from "react";
import { track } from "@/lib/analytics";

/**
 * Fires `event` once each time the dialog/sheet transitions closed → open.
 * Closing and reopening fires it again; prop changes while open do not.
 */
export function useTrackOpen(
  event: string,
  open: boolean,
  props?: Record<string, unknown>,
): void {
  const wasOpen = useRef(false);

  useEffect(() => {
    if (open && !wasOpen.current) {
      track(event, props);
    }
    wasOpen.current = open;
  }, [event, open, props]);
}
