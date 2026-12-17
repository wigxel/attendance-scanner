import { ConvexError } from "convex/values";
import type { CaptureResult } from "posthog-js";
import { posthog } from "posthog-js";
import { safeArray } from "./data.helpers";

export function getErrorMessage(error: unknown): string {
  if (error instanceof ConvexError) {
    return error.data;
  }

  if (typeof error === "string") {
    return error;
  }

  // @ts-expect-error for Cause
  const shortMessage = error?.cause?.shortMessage;
  if (shortMessage) return shortMessage;

  // @ts-expect-error for Description
  const desc = error?.description;
  if (desc) return desc;

  return String(error);
}

export function anomaly(error: unknown, ...others: unknown[]) {
  posthog.captureException(error, {
    arguments: safeArray(others),
  });
}

// Browser fetch rejections read as these strings. A failed fetch means the
// user's network failed (offline, captive portal, tablet sleep) — not a bug
// the app can fix, and posthog-js reports its own flag fetch the same way,
// which drowns real errors. Drop them before they reach PostHog.
const NETWORK_ERROR_VALUES = new Set([
  "Failed to fetch",
  "Load failed",
  "NetworkError when attempting to fetch resource.",
  "The Internet connection appears to be offline.",
]);

export function dropNetworkNoiseExceptions(
  event: CaptureResult | null,
): CaptureResult | null {
  if (event?.event !== "$exception") return event;
  const list = event.properties?.$exception_list;
  if (!Array.isArray(list) || list.length === 0) return event;
  const allNetwork = list.every(
    (entry) =>
      entry !== null &&
      typeof entry === "object" &&
      NETWORK_ERROR_VALUES.has(String(entry.value)),
  );
  return allNetwork ? null : event;
}
