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

// Browsers mask cross-origin script errors as these strings. They carry no
// message detail and (for cross-origin failures) no stack frames, so they are
// impossible to act on — the app cannot see what broke, and cannot fix it.
const CROSS_ORIGIN_MASKED_VALUES = new Set([
  "Script error.",
  "Script error",
  "Permission denied to access object",
]);

function hasStackFrames(entry: unknown): boolean {
  if (entry === null || typeof entry !== "object") return false;
  const frames = (entry as { stack?: { frames?: unknown[] } }).stack?.frames;
  return Array.isArray(frames) && frames.length > 0;
}

export function dropNetworkNoiseExceptions(
  event: CaptureResult | null,
): CaptureResult | null {
  if (event?.event !== "$exception") return event;
  const list = event.properties?.$exception_list;
  if (!Array.isArray(list) || list.length === 0) return event;
  const isOneOf = (entry: unknown, values: Set<string>): boolean =>
    entry !== null &&
    typeof entry === "object" &&
    values.has(String((entry as { value?: unknown }).value));
  const allNetwork = list.every((entry) =>
    isOneOf(entry, NETWORK_ERROR_VALUES),
  );
  const allMasked =
    list.every((entry) => isOneOf(entry, CROSS_ORIGIN_MASKED_VALUES)) &&
    !list.some(hasStackFrames);
  return allNetwork || allMasked ? null : event;
}
