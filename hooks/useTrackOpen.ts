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
  // Written in the effect, never during render. Re-running on each fresh
  // props object is harmless: only the open-transition guard above tracks.
  const wasOpen = useRef(false);

  useEffect(() => {
    if (open && !wasOpen.current) {
      track(event, props);
    }
    wasOpen.current = open;
  }, [event, open, props]);
}
