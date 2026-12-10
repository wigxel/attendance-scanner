import { TableAggregate } from "@convex-dev/aggregate";
import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import {
  addDays,
  addWeeks,
  format,
  isAfter,
  isValid,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subDays,
} from "date-fns";
import { daysUntilBirthday } from "../lib/birthday-date";
import { api, components, internal } from "./_generated/api";
import type { DataModel, Id } from "./_generated/dataModel";
import {
  internalMutation,
  type MutationCtx,
  mutation,
  query,
} from "./_generated/server";
import { requirePrivilege } from "./acl";
import { deleteConfig, getConfig, setConfig } from "./config";
import { DEFAULT_LIMIT } from "./constants";
import { lagosDay } from "./kpis";
import { checkInModeValidator } from "./shared";

export const updateProfile = mutation({
  args: {
    userId: v.string(),
    firstName: v.string(),
    lastName: v.string(),
    phoneNumber: v.optional(v.string()),
    email: v.optional(v.string()),
    occupation: v.union(v.id("occupations"), v.literal("None")),
  },
  handler: async (ctx, args) => {
    const profile = await ctx.db
      .query("profile")
      .withIndex("by_user_id", (q) => q.eq("id", args.userId))
      .first();

    if (!profile) {
      throw new ConvexError("Profile not found");
    }

    await ctx.db.patch(profile._id, {
      firstName: args.firstName,
      lastName: args.lastName,
      phoneNumber: args.phoneNumber,
      email: args.email,
      occupation: args.occupation as Id<"occupations"> | "None",
    });

    return profile._id;
  },
});

export const setCheckInMode = mutation({
  args: {
    userId: v.string(),
    mode: v.union(v.literal("auto"), checkInModeValidator),
  },
  handler: async (ctx, args) => {
    await requirePrivilege(ctx, "user:update");

    const profile = await ctx.db
      .query("profile")
      .withIndex("by_user_id", (q) => q.eq("id", args.userId))
      .first();

    if (!profile) {
      throw new ConvexError("Profile not found");
    }

    // `auto` clears the label so the app-wide default applies again.
    await ctx.db.patch(profile._id, {
      checkInMode: args.mode === "auto" ? undefined : args.mode,
    });

    return profile._id;
  },
});

export const getVisitHistory = query({
  args: { paginationOpts: paginationOptsValidator, userId: v.string() },
  handler: async (ctx, args) => {
    const visits = await ctx.db
      .query("daily_register")
      .withIndex("user", (q) => q.eq("userId", args.userId))
      .order("desc")
      .paginate(args.paginationOpts);

    const enrichedVisits = await Promise.all(
      visits.page.map(async (visit) => {
        let adminName = "Unknown";

        if (visit.admitted_by) {
          const user = await ctx.db
            .get(visit.admitted_by as Id<"users">)
            .catch(() => null);

          if (user) {
            adminName = user.name ?? adminName;
          }
        }

        return { ...visit, adminName };
      }),
    );

    return { ...visits, page: enrichedVisits };
  },
});

// when this customer was registered: the write time of their earliest scan
// row (the `user` index orders by userId then _creationTime, so the first
// row returned is the first one written). No scans yet means no registration.
export const getRegistration = query({
  args: { userId: v.string() },
  handler: async (ctx, args): Promise<number | null> => {
    const firstScan = await ctx.db
      .query("daily_register")
      .withIndex("user", (q) => q.eq("userId", args.userId))
      .order("asc")
      .first();

    return firstScan?._creationTime ?? null;
  },
});

export const getCustomerVisitTrend = query({
  args: {
    userId: v.string(),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = args.limit ?? DEFAULT_LIMIT;
    const visits = await ctx.db
      .query("daily_register")
      .withIndex("user", (q) => q.eq("userId", args.userId))
      .order("asc")
      .take(limit);

    if (visits.length === 0) return [];

    const grouped = new Map<string, number>();
    for (const v of visits) {
      const visitDate = parseISO(v.timestamp);
      const weekStart = format(startOfWeek(visitDate), "yyyy-MM-dd");
      grouped.set(weekStart, (grouped.get(weekStart) || 0) + 1);
    }

    const timestamps = visits.map((v) => parseISO(v.timestamp));
    const start = new Date(Math.min(...timestamps.map((d) => d.getTime())));
    const end = new Date(Math.max(...timestamps.map((d) => d.getTime())));

    const result = [];
    let current = startOfWeek(start);
    while (!isAfter(current, startOfWeek(end))) {
      const dateStr = format(current, "yyyy-MM-dd");
      result.push({
        date: format(current, "MMM d"), // formatting for chart
        visits: grouped.get(dateStr) || 0,
      });
      current = addWeeks(current, 1);
    }

    return result;
  },
});

export const profileAggregate = new TableAggregate<{
  Key: number;
  DataModel: DataModel;
  TableName: "profile";
}>(components.customerStats, {
  sortKey: (doc) => doc._creationTime,
});

export const visitsAggregate = new TableAggregate<{
  Namespace: string;
  Key: number;
  DataModel: DataModel;
  TableName: "daily_register";
}>(components.customerStats, {
  namespace: (doc) => doc.userId,
  sortKey: (doc) => parseISO(doc.timestamp).getTime(),
});

const metricKinds = v.union(
  v.literal("totalCustomers"),
  v.literal("newCustomers"),
  v.literal("activeCustomers"),
  v.literal("repeatCustomerRate"),
  v.literal("avgVisitsPerCustomer"),
  v.literal("lapsedCustomers"),
);

export type MetricKind =
  | "totalCustomers"
  | "newCustomers"
  | "activeCustomers"
  | "repeatCustomerRate"
  | "avgVisitsPerCustomer"
  | "lapsedCustomers";

/**
 * Returns the total number of registered customer profiles.
 * Uses the `profileAggregate` B-tree for an O(log n) count.
 */
export const countTotalCustomers = query({
  handler: async (ctx) => {
    return await profileAggregate.count(ctx);
  },
});

/**
 * Returns the number of customer profiles created in `[startTime, endTime)`.
 * Useful for counting new customers since a given timestamp (e.g. start of month).
 *
 * `endTime` must be passed when computing a historical day, otherwise profiles
 * created after that day are counted into it.
 *
 * @param startTime - Unix timestamp (ms) used as the inclusive lower bound.
 * @param endTime   - Unix timestamp (ms) used as the exclusive upper bound.
 */
export const countNewCustomers = query({
  args: {
    startTime: v.number(),
    endTime: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const lower = { key: args.startTime, inclusive: true };
    if (args.endTime === undefined) {
      return await profileAggregate.count(ctx, { bounds: { lower } });
    }
    return await profileAggregate.count(ctx, {
      bounds: { lower, upper: { key: args.endTime, inclusive: false } },
    });
  },
});

/**
 * Returns the list of customer profiles created on or after `startTime`.
 * Intended to be used to display new customers in the tooltip.
 *
 * @param startTime - Unix timestamp (ms) used as the inclusive lower bound.
 */
export const listNewCustomers = query({
  args: {
    startTime: v.number(),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = args.limit ?? DEFAULT_LIMIT;
    const profiles = await ctx.db
      .query("profile")
      .filter((q) => q.gte(q.field("_creationTime"), args.startTime))
      .order("desc")
      .take(limit);

    return profiles;
  },
});

/**
 * Returns the number of distinct customers who visited in `[startTime, endTime)`.
 * A customer is active when they checked in during the window — when they
 * registered is irrelevant.
 *
 * @param startTime - Unix timestamp (ms) used as the inclusive lower bound.
 * @param endTime   - Unix timestamp (ms) used as the exclusive upper bound.
 *                    Defaults to now.
 */
export const countActiveCustomers = query({
  args: {
    startTime: v.number(),
    endTime: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const fromISO = new Date(args.startTime).toISOString();
    const toISO = new Date(args.endTime ?? Date.now()).toISOString();
    const visits = await ctx.db
      .query("daily_register")
      .withIndex("by_timestamp", (q) =>
        q.gte("timestamp", fromISO).lt("timestamp", toISO),
      )
      .collect();

    return new Set(visits.map((visit) => visit.userId)).size;
  },
});

// ---------------------------------------------------------------------------
// Core per-day computation helper
// ---------------------------------------------------------------------------

/**
 * Computes and upserts all customer metrics for a single calendar day.
 * Shared by both the daily cron (`computeMetrics`) and the
 * historical backfill (`backfillMetrics`).
 *
 * @param ctx  - Convex mutation context.
 * @param date - Target date in `yyyy-MM-dd` format.
 */
async function computeMetricsForDate(
  ctx: MutationCtx,
  date: string,
): Promise<void> {
  const targetDate = parseISO(date);
  const monthStart = startOfMonth(targetDate);
  const thirtyDaysAgo = subDays(targetDate, 30);
  // Everything a day's metrics report must stop at the end of that day.
  // Without this cap a backfilled day counts visits and profiles that happened
  // long after it, so historical metrics grow every time the backfill runs.
  const nextDayStart = addDays(targetDate, 1);

  const totalCustomers = await ctx.runQuery(api.customers.countTotalCustomers);
  const monthStartTime = monthStart.getTime();
  const thirtyDaysAgoTime = thirtyDaysAgo.getTime();
  const nextDayStartTime = nextDayStart.getTime();

  const newCustomers = await ctx.runQuery(api.customers.countNewCustomers, {
    startTime: monthStartTime,
    endTime: nextDayStartTime,
  });

  const activeCustomers = await ctx.runQuery(
    api.customers.countActiveCustomers,
    {
      startTime: thirtyDaysAgoTime,
      endTime: nextDayStartTime,
    },
  );

  const allRegisters = await ctx.db
    .query("daily_register")
    .withIndex("by_timestamp", (q) =>
      q
        .gte("timestamp", monthStart.toISOString())
        .lt("timestamp", nextDayStart.toISOString()),
    )
    .collect();

  const userVisitCounts = new Map<string, number>();
  for (const reg of allRegisters) {
    userVisitCounts.set(reg.userId, (userVisitCounts.get(reg.userId) ?? 0) + 1);
  }

  const repeatVisitors = Array.from(userVisitCounts.values()).filter(
    (count) => count >= 2,
  ).length;
  const repeatCustomerRate =
    userVisitCounts.size > 0
      ? Math.round((repeatVisitors / userVisitCounts.size) * 100)
      : 0;

  const totalVisits = allRegisters.length;
  const avgVisitsPerCustomer =
    userVisitCounts.size > 0
      ? Math.round((totalVisits / userVisitCounts.size) * 10) / 10
      : 0;

  const lapsedCustomers = Math.max(0, totalCustomers - activeCustomers);

  const metrics = [
    { kind: "totalCustomers", value: totalCustomers },
    { kind: "newCustomers", value: newCustomers },
    { kind: "activeCustomers", value: activeCustomers },
    { kind: "repeatCustomerRate", value: repeatCustomerRate },
    { kind: "avgVisitsPerCustomer", value: avgVisitsPerCustomer },
    { kind: "lapsedCustomers", value: lapsedCustomers },
  ] as const;

  // Upsert each metric record.
  for (const metric of metrics) {
    const existing = await ctx.db
      .query("app_metrics")
      .withIndex("by_date_category_kind", (q) =>
        q.eq("date", date).eq("category", "customer").eq("kind", metric.kind),
      )
      .unique();

    if (existing) {
      await ctx.db.patch(existing._id, { value: metric.value });
    } else {
      await ctx.db.insert("app_metrics", {
        date,
        category: "customer",
        kind: metric.kind,
        value: metric.value,
      });
    }
  }

  // Refresh top-customers snapshot for this date.
  const topCustomers = Array.from(userVisitCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 50);

  const existingTopCustomers = await ctx.db
    .query("app_metrics_top_customers")
    .withIndex("by_date", (q) => q.eq("date", date))
    .collect();

  for (const tc of existingTopCustomers) {
    await ctx.db.delete(tc._id);
  }

  for (const [userId, visits] of topCustomers) {
    await ctx.db.insert("app_metrics_top_customers", {
      date,
      userId,
      visits,
    });
  }
}

// ---------------------------------------------------------------------------
// Input validation
// ---------------------------------------------------------------------------

/**
 * Parses and validates a date string argument.
 *
 * Accepts `yyyy-MM-dd` format only. Throws a `ConvexError` with a descriptive
 * message if the input is missing, malformed, or represents an invalid
 * calendar date (e.g. `"2024-02-30"`).
 *
 * @param value    - The raw string from the caller.
 * @param argName  - Name of the argument, used in the error message.
 * @returns A normalised `yyyy-MM-dd` string.
 */
function parseDateArg(value: string, argName = "date"): string {
  // Must match yyyy-MM-dd exactly.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new ConvexError(
      `Invalid ${argName}: "${value}". Expected format: yyyy-MM-dd (e.g. "2024-03-15").`,
    );
  }

  const parsed = parseISO(value);

  if (!isValid(parsed)) {
    throw new ConvexError(
      `Invalid ${argName}: "${value}" is not a real calendar date.`,
    );
  }

  // Normalise back to yyyy-MM-dd in case of any edge cases.
  return format(parsed, "yyyy-MM-dd");
}

// ---------------------------------------------------------------------------
// Exported mutations
// ---------------------------------------------------------------------------

/**
 * Internal cron-triggered mutation that computes and persists customer metrics
 * for a given day into the `app_metrics` table. Also refreshes the
 * `app_metrics_top_customers` table with the top 50 most-visited customers.
 *
 * @param day - Target date in `yyyy-MM-dd` format. Defaults to yesterday
 *              when omitted, which is the standard cron usage.
 */
export const computeMetrics = internalMutation({
  args: {
    day: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const date = args.day
      ? parseDateArg(args.day, "day")
      : format(subDays(new Date(), 1), "yyyy-MM-dd");
    await computeMetricsForDate(ctx, date);
  },
});

// Config keys
const CONFIG_LOCK = "processing_backfill";
const CONFIG_LAST_DATE = "last_processed_backfill";
const CONFIG_HEARTBEAT = "backfill_heartbeat";

/**
 * How long (ms) without a heartbeat before a lock is considered stale.
 * Each `backfillMetrics` tick refreshes the heartbeat, so 10 minutes gives
 * generous headroom above the Convex mutation timeout (~2 min).
 */
const LOCK_TTL_MS = 10 * 60 * 1000; // 10 minutes

// ---------------------------------------------------------------------------
// Backfill mutations
// ---------------------------------------------------------------------------

/**
 * Kicks off the historical backfill process.
 *
 * Sets the `processing_backfill` lock in the `config` table and schedules
 * the first `backfillMetrics` invocation. Rejects if a backfill is already
 * running unless `force: true` is passed.
 *
 * @param startFrom - Date (`yyyy-MM-dd`) to begin from. When omitted and no
 *                    prior progress exists, the earliest `daily_register`
 *                    record determines the start. When omitted but progress
 *                    exists, the run resumes from the last processed date.
 * @param force     - If `true`, clears any existing lock and restarts.
 */
export const startBackfill = internalMutation({
  args: {
    startFrom: v.optional(v.string()),
    force: v.optional(v.boolean()),
    dryRun: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    // Validate startFrom before touching any state.
    const startFrom = args.startFrom
      ? parseDateArg(args.startFrom, "startFrom")
      : undefined;

    const lock = await getConfig(ctx, CONFIG_LOCK);
    const heartbeat = await getConfig(ctx, CONFIG_HEARTBEAT);
    const isStale = !heartbeat || Date.now() - Number(heartbeat) > LOCK_TTL_MS;
    const isCurrentlyLocked = lock === "true" && !isStale;

    if (args.dryRun) {
      let simulatedStartDate = startFrom;

      if (!simulatedStartDate) {
        const lastProcessed = await getConfig(ctx, CONFIG_LAST_DATE);
        if (lastProcessed) {
          simulatedStartDate = format(
            addDays(startOfDay(parseISO(lastProcessed)), 1),
            "yyyy-MM-dd",
          );
        } else {
          const earliest = await ctx.db
            .query("daily_register")
            .order("asc")
            .first();
          simulatedStartDate = earliest
            ? format(startOfDay(parseISO(earliest.timestamp)), "yyyy-MM-dd")
            : undefined;
        }
      }

      const yesterday = startOfDay(subDays(new Date(), 1));
      const wouldProcess =
        !!simulatedStartDate &&
        !isAfter(parseISO(simulatedStartDate), yesterday);

      return {
        dryRun: true,
        wouldProcess,
        wouldStartFrom: simulatedStartDate ?? null,
        wouldEndAt: format(yesterday, "yyyy-MM-dd"),
        isCurrentlyLocked,
      };
    }

    if (isCurrentlyLocked && !args.force) {
      return {
        started: false,
        reason:
          "A backfill is already running. Pass force: true to override, or wait for it to finish.",
      };
    }

    // If a new startFrom is provided, reset progress so we start fresh.
    if (startFrom) {
      await setConfig(ctx, CONFIG_LAST_DATE, ""); // empty = start from startFrom
    }

    await setConfig(ctx, CONFIG_LOCK, "true");

    // Store the explicit start date so backfillMetrics can read it.
    if (startFrom) {
      await setConfig(ctx, CONFIG_LAST_DATE, "");
      await setConfig(ctx, "backfill_start_date", startFrom);
    } else if (!args.force) {
      // Fresh start with no explicit override — clear any stale start anchor.
      await deleteConfig(ctx, "backfill_start_date");
    }

    // Schedule the first day.
    await ctx.scheduler.runAfter(0, internal.customers.backfillMetrics);

    return { started: true };
  },
});

/**
 * Processes a single calendar day of metrics and then schedules itself for
 * the next day. Called repeatedly by the scheduler until all days are done.
 *
 * Progress is committed after each day, so failures only lose the
 * in-progress day — the next manual or automatic retry resumes from the
 * last successfully persisted date.
 *
 * Do **not** call this directly; use `startBackfill` instead.
 */
export const backfillMetrics = internalMutation({
  handler: async (ctx) => {
    // Guard: bail if the lock has been cleared (e.g. by cancelBackfill).
    const lock = await getConfig(ctx, CONFIG_LOCK);
    if (lock !== "true") return;

    // Refresh heartbeat so startBackfill can detect a live vs. stale process.
    await setConfig(ctx, CONFIG_HEARTBEAT, String(Date.now()));

    // Determine the next date to process.
    const lastProcessed = await getConfig(ctx, CONFIG_LAST_DATE);
    const explicitStart = await getConfig(ctx, "backfill_start_date");

    let nextDate: Date;

    if (lastProcessed) {
      // Resume: advance one day past the last successfully processed date.
      nextDate = addDays(startOfDay(parseISO(lastProcessed)), 1);
    } else if (explicitStart) {
      // First run with an explicit startFrom override.
      nextDate = startOfDay(parseISO(explicitStart));
    } else {
      // First run with no override: find the earliest daily_register record.
      const earliest = await ctx.db
        .query("daily_register")
        .order("asc")
        .first();

      if (!earliest) {
        // No data to backfill.
        await setConfig(ctx, CONFIG_LOCK, "false");
        return;
      }

      nextDate = startOfDay(parseISO(earliest.timestamp));
    }

    const yesterday = startOfDay(subDays(new Date(), 1));

    if (isAfter(nextDate, yesterday)) {
      // All days have been processed — release the lock.
      await setConfig(ctx, CONFIG_LOCK, "false");
      return;
    }

    // Process this single day.
    const dateStr = format(nextDate, "yyyy-MM-dd");
    await computeMetricsForDate(ctx, dateStr);

    // Persist progress AFTER successful computation.
    await setConfig(ctx, CONFIG_LAST_DATE, dateStr);

    // Schedule the next day.
    await ctx.scheduler.runAfter(0, internal.customers.backfillMetrics);
  },
});

/**
 * Clears the `processing_backfill` lock and heartbeat so a new backfill can
 * be started. Use this to recover from a stuck or failed backfill job.
 * Note: with stale-lock detection, manual cancellation is rarely needed.
 */
export const cancelBackfill = internalMutation({
  handler: async (ctx) => {
    await setConfig(ctx, CONFIG_LOCK, "false");
    await deleteConfig(ctx, CONFIG_HEARTBEAT);
  },
});

/**
 * Returns the current backfill state for monitoring.
 *
 * - `isRunning`        – whether the lock is currently set to `"true"`
 * - `isStale`         – lock is set but the heartbeat is older than `LOCK_TTL_MS`
 *                       (indicates a dead process that can be auto-recovered)
 * - `lastHeartbeatMs` – raw epoch ms of the last heartbeat, or `null`
 * - `lastProcessedDate` – last successfully written date
 * - `startDate`       – the configured start anchor
 */
export const getBackfillStatus = query({
  handler: async (ctx) => {
    const records = await ctx.db.query("config").collect();
    const map = Object.fromEntries(records.map((r) => [r.key, r.value]));
    const lastHeartbeatMs = map[CONFIG_HEARTBEAT]
      ? Number(map[CONFIG_HEARTBEAT])
      : null;
    return {
      isRunning: map[CONFIG_LOCK] === "true",
      isStale:
        lastHeartbeatMs !== null && Date.now() - lastHeartbeatMs > LOCK_TTL_MS,
      lastHeartbeatMs,
      lastProcessedDate: map[CONFIG_LAST_DATE] ?? null,
      startDate: map.backfill_start_date ?? null,
    };
  },
});

/**
 * Retrieves aggregated values for a single customer metric kind over a date
 * range from the `app_metrics` table.
 *
 * @param kind        - The metric to query (e.g. `"totalCustomers"`).
 * @param start       - Start date string `yyyy-MM-dd` (defaults to 30 days ago).
 * @param end         - End date string `yyyy-MM-dd` (defaults to today).
 * @param aggregation - How to reduce multiple records:
 *                      `"sum"` adds all values,
 *                      `"avg"` averages them,
 *                      `"latest"` (default) returns the most recent record.
 * @returns The aggregated number, or `null` if no records exist for the range.
 */
export const getCustomerMetrics = query({
  args: {
    kind: metricKinds,
    start: v.optional(v.string()),
    end: v.optional(v.string()),
    aggregation: v.optional(
      v.union(v.literal("sum"), v.literal("avg"), v.literal("latest")),
    ),
  },
  handler: async (ctx, args) => {
    const now = new Date();
    const defaultEnd = format(now, "yyyy-MM-dd");
    const defaultStart = format(subDays(now, 30), "yyyy-MM-dd");

    const start = args.start ?? defaultStart;
    const end = args.end ?? defaultEnd;

    const records = await ctx.db
      .query("app_metrics")
      .withIndex("by_date_category_kind", (q) => q.gte("date", start))
      .filter((q) =>
        q.and(
          q.lte(q.field("date"), end),
          q.eq(q.field("category"), "customer"),
          q.eq(q.field("kind"), args.kind),
        ),
      )
      .collect();

    if (records.length === 0) return null;

    const values = records.map((r) => r.value);
    const aggregation = args.aggregation ?? "latest";

    if (aggregation === "sum") {
      return values.reduce((a, b) => a + b, 0);
    }
    if (aggregation === "avg") {
      return (
        Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) /
        10
      );
    }
    const latest = records.sort((a, b) => b.date.localeCompare(a.date))[0];
    return latest?.value ?? null;
  },
});

/**
 * Returns the top customers ranked by visit count for a given date, enriched
 * with profile names from the `profile` table.
 *
 * @param start - Start date string `yyyy-MM-dd` (defaults to start of current month).
 * @param end   - End date string `yyyy-MM-dd` (defaults to today).
 * @param limit - Maximum number of results to return (defaults to 50).
 * @param filter - Filter by access plan: "all", "free", or "paid" (defaults to "all").
 * @returns Array of `{ userId, name, visits, accessPlan }` sorted by visits descending.
 */
export const getTopCustomers = query({
  args: {
    start: v.optional(v.string()),
    end: v.optional(v.string()),
    limit: v.optional(v.number()),
    filter: v.optional(
      v.union(v.literal("all"), v.literal("free"), v.literal("paid")),
    ),
  },
  handler: async (ctx, args) => {
    const now = new Date();
    const defaultEnd = format(now, "yyyy-MM-dd");
    const defaultStart = format(startOfMonth(now), "yyyy-MM-dd");

    const end = args.end ?? defaultEnd;
    const start = args.start ?? defaultStart;
    const filter = args.filter ?? "all";

    const startISO = startOfDay(parseISO(start)).toISOString();
    const endISO = startOfDay(addDays(parseISO(end), 1)).toISOString();

    const profiles = await ctx.db.query("profile").collect();

    const visitCounts = await Promise.all(
      profiles.map(async (profile) => {
        const registers = await ctx.db
          .query("daily_register")
          .withIndex("user", (q) => q.eq("userId", profile.id))
          .filter((q) =>
            q.and(
              q.gte(q.field("timestamp"), startISO),
              q.lt(q.field("timestamp"), endISO),
            ),
          )
          .collect();

        const count = registers.length;

        if (count === 0) return null;

        // Timestamps are ISO-8601 UTC strings, so a plain string compare is
        // chronological. `parseInt(timestamp, 10)` only ever reads the year.
        const mostRecent = registers.reduce((latest, visit) =>
          visit.timestamp > latest.timestamp ? visit : latest,
        );
        const accessPlan = mostRecent.access.kind;

        return {
          userId: profile.id,
          name: `${profile.firstName} ${profile.lastName}`,
          visits: count,
          accessPlan,
        };
      }),
    );

    let filtered = visitCounts.filter(
      (uv): uv is NonNullable<typeof uv> => uv !== null,
    );

    if (filter !== "all") {
      filtered = filtered.filter((uv) => uv.accessPlan === filter);
    }

    const limit = args.limit ?? DEFAULT_LIMIT;
    const sorted = filtered.sort((a, b) => b.visits - a.visits).slice(0, limit);

    return sorted;
  },
});

export const backfillVisitsAggregate = internalMutation({
  handler: async (ctx) => {
    const registers = await ctx.db.query("daily_register").collect();
    for (const reg of registers) {
      await visitsAggregate.insert(ctx, reg);
    }
  },
});

/** How far ahead the dashboard birthday card looks. */
export const BIRTHDAY_WINDOW_DAYS = 30;

/**
 * Admin dashboard card: every profile with a birthday set whose next
 * occurrence (Africa/Lagos) falls within the next 30 days, soonest first.
 * "02-29" is treated as 03-01 in non-leap years.
 *
 * @returns Rows sorted by days ahead then name, capped at 50.
 */
export const listUpcomingBirthdays = query({
  args: {},
  handler: async (ctx) => {
    await requirePrivilege(ctx, "booking:read");

    // Anchor the window to the Lagos day, not the server's own midnight.
    const lagos = lagosDay(Date.now());
    const reference = new Date(lagos.year, lagos.month - 1, lagos.day);

    const profiles = await ctx.db.query("profile").collect();

    const rows: Array<{
      profileId: string;
      name: string;
      daysAhead: number;
      nextDate: string;
    }> = [];

    for (const profile of profiles) {
      const { birthday } = profile;
      if (!birthday) continue;

      const daysAhead = daysUntilBirthday(birthday, reference);
      if (daysAhead === null || daysAhead > BIRTHDAY_WINDOW_DAYS) continue;

      rows.push({
        profileId: profile._id,
        name: `${profile.firstName} ${profile.lastName}`,
        daysAhead,
        nextDate: format(addDays(reference, daysAhead), "yyyy-MM-dd"),
      });
    }

    return rows
      .sort((a, b) => a.daysAhead - b.daysAhead || a.name.localeCompare(b.name))
      .slice(0, 50);
  },
});
