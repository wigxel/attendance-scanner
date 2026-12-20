import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { internalMutation, mutation, query } from "./_generated/server";
import { requirePrivilege } from "./acl";
import { readId } from "./myFunctions";

const LAGOS = "Africa/Lagos";
const UNDO_WINDOW_MS = 10 * 60 * 1000;
const MAX_RANGE_DAYS = 93;

const cadenceValidator = v.union(
  v.literal("daily"),
  v.literal("weekly"),
  v.literal("monthly"),
);

const kpiValidator = v.object({
  title: v.string(),
  description: v.optional(v.string()),
  cadence: cadenceValidator,
  audience: v.union(v.literal("day"), v.literal("night"), v.literal("all")),
  dueWeekday: v.optional(v.number()),
  dueMonthDay: v.optional(v.number()),
  points: v.number(),
  isActive: v.boolean(),
  windowStart: v.optional(v.string()),
  windowEnd: v.optional(v.string()),
});

type DueFields = { dueWeekday?: number; dueMonthDay?: number };

function checkDueFields(args: DueFields) {
  if (
    args.dueWeekday !== undefined &&
    !(args.dueWeekday >= 0 && args.dueWeekday <= 6)
  ) {
    throw new Error("dueWeekday must be 0 (Monday) to 6 (Sunday).");
  }
  if (
    args.dueMonthDay !== undefined &&
    !(args.dueMonthDay >= 1 && args.dueMonthDay <= 31)
  ) {
    throw new Error("dueMonthDay must be 1 to 31.");
  }
}

type LagosParts = {
  year: number;
  month: number;
  day: number;
  hhmm: string;
};

export function lagosParts(now: number): LagosParts {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: LAGOS,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts: Record<string, string> = {};
  for (const p of fmt.formatToParts(new Date(now))) {
    if (p.type !== "literal") parts[p.type] = p.value;
  }
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hhmm: `${parts.hour}:${parts.minute}`,
  };
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function dayKey(parts: LagosParts) {
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
}

export function isoWeekKey(year: number, month: number, day: number) {
  const date = new Date(Date.UTC(year, month - 1, day));
  const dow = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - dow + 3);
  const yearOfThursday = date.getUTCFullYear();
  const firstThursday = new Date(Date.UTC(yearOfThursday, 0, 4));
  const fDow = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - fDow + 3);
  const week =
    1 + Math.round((date.getTime() - firstThursday.getTime()) / 604800000);
  return `${yearOfThursday}-W${pad(week)}`;
}

export function periodKeyFor(
  cadence: "daily" | "weekly" | "monthly",
  parts: LagosParts,
) {
  if (cadence === "daily") return dayKey(parts);
  if (cadence === "weekly")
    return isoWeekKey(parts.year, parts.month, parts.day);
  return `${parts.year}-${pad(parts.month)}`;
}

type KpiWindow = { windowStart?: string; windowEnd?: string };

export function windowAllows(rule: KpiWindow, hhmm: string) {
  if (!rule.windowStart && !rule.windowEnd) return true;
  const start = rule.windowStart ?? "00:00";
  const end = rule.windowEnd ?? "23:59";
  // Overnight windows (e.g. 18:00–06:00) wrap past midnight.
  if (end <= start) return hhmm >= start || hhmm <= end;
  return start <= hhmm && hhmm <= end;
}

export type LagosDay = {
  year: number;
  month: number;
  day: number;
  /** 0=Monday..6=Sunday */
  weekdayMon0: number;
  daysInMonth: number;
};

export function lagosDay(ms: number): LagosDay {
  const p = lagosParts(ms);
  const dow = new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay();
  return {
    year: p.year,
    month: p.month,
    day: p.day,
    weekdayMon0: (dow + 6) % 7,
    daysInMonth: new Date(Date.UTC(p.year, p.month, 0)).getUTCDate(),
  };
}

export function dayKeyOf(day: LagosDay) {
  return `${day.year}-${pad(day.month)}-${pad(day.day)}`;
}

export function lagosDayFromKey(date: string): LagosDay {
  const [year, month, day] = date.split("-").map(Number);
  return {
    year,
    month,
    day,
    weekdayMon0: (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7,
    daysInMonth: new Date(Date.UTC(year, month, 0)).getUTCDate(),
  };
}

export function dayBounds(date: string) {
  const fromMs = Date.parse(`${date}T00:00:00+01:00`);
  return { fromMs, toMs: fromMs + 86400000 - 1 };
}

export type KpiDue = {
  cadence: string;
  dueWeekday?: number;
  dueMonthDay?: number;
};

export function isDue(kpi: KpiDue, day: LagosDay) {
  if (kpi.cadence === "weekly" && kpi.dueWeekday !== undefined) {
    return day.weekdayMon0 >= kpi.dueWeekday;
  }
  if (kpi.cadence === "monthly" && kpi.dueMonthDay !== undefined) {
    return day.day >= Math.min(kpi.dueMonthDay, day.daysInMonth);
  }
  return true;
}

type CompletionInsert = {
  kpiId?: Id<"kpis">;
  instanceId?: Id<"kpiInstances">;
  periodKey: string;
  completedBy: string;
  completedAt: number;
  pointsEarned: number;
};

async function findPresetCompletion(
  ctx: QueryCtx,
  kpiId: Id<"kpis">,
  periodKey: string,
  userId: string,
): Promise<Doc<"kpiCompletions"> | null> {
  return await ctx.db
    .query("kpiCompletions")
    .withIndex("by_kpi_period_user", (q) =>
      q.eq("kpiId", kpiId).eq("periodKey", periodKey).eq("completedBy", userId),
    )
    .first();
}

async function findInstanceCompletion(
  ctx: QueryCtx,
  instanceId: Id<"kpiInstances">,
  periodKey: string,
  userId: string,
): Promise<Doc<"kpiCompletions"> | null> {
  return await ctx.db
    .query("kpiCompletions")
    .withIndex("by_instance_period_user", (q) =>
      q
        .eq("instanceId", instanceId)
        .eq("periodKey", periodKey)
        .eq("completedBy", userId),
    )
    .first();
}

function checklistStatus(
  completion: { completedAt: number } | null,
  now: number,
) {
  return {
    completed: completion !== null,
    completedAt: completion?.completedAt ?? null,
    undoable:
      completion !== null && now - completion.completedAt <= UNDO_WINDOW_MS,
  };
}

async function settleToggle(
  ctx: MutationCtx,
  existing: Doc<"kpiCompletions"> | null,
  insert: CompletionInsert,
  now: number,
): Promise<{ checked: boolean }> {
  if (existing) {
    if (now - existing.completedAt > UNDO_WINDOW_MS) {
      throw new Error("Check is locked and cannot be undone.");
    }
    await ctx.db.delete("kpiCompletions", existing._id);
    return { checked: false };
  }
  await ctx.db.insert("kpiCompletions", insert);
  return { checked: true };
}

async function availableForDay(
  ctx: QueryCtx,
  kpis: Doc<"kpis">[],
  date: string,
  day: LagosDay,
): Promise<number> {
  const presetPoints = kpis
    .filter((kpi) => isDue(kpi, day))
    .reduce((sum, kpi) => sum + kpi.points, 0);
  const instances = await ctx.db
    .query("kpiInstances")
    .withIndex("by_date", (q) => q.eq("date", date))
    .collect();
  return presetPoints + instances.reduce((sum, inst) => sum + inst.points, 0);
}

async function closedDates(
  ctx: QueryCtx,
  days: string[],
): Promise<Set<string>> {
  const rows = await Promise.all(
    days.map((date) =>
      ctx.db
        .query("kpiDailyScores")
        .withIndex("by_date", (q) => q.eq("date", date))
        .first(),
    ),
  );
  return new Set(rows.filter((row) => row !== null).map((row) => row.date));
}

export const myChecklist = query({
  args: {},
  handler: async (ctx) => {
    const caller = await readId(ctx);
    if (!caller) return [];
    const callerId = String(caller);
    const now = Date.now();
    const parts = lagosParts(now);
    const today = lagosDay(now);
    const todayKey = dayKeyOf(today);
    const kpis = await ctx.db
      .query("kpis")
      .filter((q) => q.eq(q.field("isActive"), true))
      .collect();
    const items = [];
    for (const kpi of kpis) {
      if (!isDue(kpi, today)) continue;
      const periodKey = periodKeyFor(kpi.cadence, parts);
      const completion = await findPresetCompletion(
        ctx,
        kpi._id,
        periodKey,
        callerId,
      );
      items.push({
        ...kpi,
        kind: "preset" as const,
        periodKey,
        windowOpen: windowAllows(kpi, parts.hhmm),
        ...checklistStatus(completion, now),
      });
    }
    const instances = await ctx.db
      .query("kpiInstances")
      .withIndex("by_date", (q) => q.eq("date", todayKey))
      .collect();
    // Carried-over tasks (e.g. the welcome gift) stay on the checklist past
    // their date until completed; drop the ones this caller already did.
    const allCarried = await ctx.db
      .query("kpiInstances")
      .filter((q) => q.eq(q.field("carryOver"), true))
      .collect();
    const carried = [];
    for (const inst of allCarried) {
      if (inst.date === todayKey) continue;
      if (await findInstanceCompletion(ctx, inst._id, inst.date, callerId)) {
        continue;
      }
      carried.push(inst);
    }
    for (const instance of [...instances, ...carried]) {
      const completion = await findInstanceCompletion(
        ctx,
        instance._id,
        todayKey,
        callerId,
      );
      items.push({
        _id: instance._id,
        _creationTime: instance._creationTime,
        kind: "priority" as const,
        instanceId: instance._id,
        title: instance.title,
        points: instance.points,
        periodKey: todayKey,
        windowOpen: true,
        ...checklistStatus(completion, now),
      });
    }
    return items.sort((a, b) => a._creationTime - b._creationTime);
  },
});

export const listAll = query({
  args: {},
  handler: async (ctx) => {
    await requirePrivilege(ctx, "kpis:manage");
    return await ctx.db.query("kpis").collect();
  },
});

export const toggleCheck = mutation({
  args: {
    kpiId: v.optional(v.id("kpis")),
    instanceId: v.optional(v.id("kpiInstances")),
  },
  handler: async (ctx, args) => {
    await requirePrivilege(ctx, "kpis:complete");
    const caller = await readId(ctx);
    if (!caller) throw new Error("Authentication required.");
    if ((args.kpiId == null) === (args.instanceId == null)) {
      throw new Error("Provide exactly one of kpiId or instanceId.");
    }
    const callerId = String(caller);
    const now = Date.now();

    if (args.instanceId) {
      const instance = await ctx.db.get("kpiInstances", args.instanceId);
      if (!instance) throw new Error("KPI not found.");
      // Carried-over tasks never expire — the customer already earned them.
      if (instance.date !== dayKeyOf(lagosDay(now)) && !instance.carryOver) {
        throw new Error("This KPI has expired.");
      }
      const existing = await findInstanceCompletion(
        ctx,
        instance._id,
        instance.date,
        callerId,
      );
      return settleToggle(
        ctx,
        existing,
        {
          instanceId: instance._id,
          periodKey: instance.date,
          completedBy: callerId,
          completedAt: now,
          pointsEarned: instance.points,
        },
        now,
      );
    }

    const kpiId = args.kpiId;
    if (kpiId == null) throw new Error("KPI not found.");
    const kpi = await ctx.db.get("kpis", kpiId);
    if (!kpi?.isActive) throw new Error("KPI not found.");
    const parts = lagosParts(now);
    if (!isDue(kpi, lagosDay(now))) {
      throw new Error("This KPI is not due yet.");
    }
    if (!windowAllows(kpi, parts.hhmm)) {
      throw new Error("This KPI cannot be checked at this time.");
    }
    const periodKey = periodKeyFor(kpi.cadence, parts);
    const existing = await findPresetCompletion(
      ctx,
      kpi._id,
      periodKey,
      callerId,
    );
    return settleToggle(
      ctx,
      existing,
      {
        kpiId: kpi._id,
        periodKey,
        completedBy: callerId,
        completedAt: now,
        pointsEarned: kpi.points,
      },
      now,
    );
  },
});

export const createKpi = mutation({
  args: kpiValidator.fields,
  handler: async (ctx, args) => {
    await requirePrivilege(ctx, "kpis:manage");
    checkDueFields(args);
    return await ctx.db.insert("kpis", args);
  },
});

export const updateKpi = mutation({
  args: { kpiId: v.id("kpis"), ...kpiValidator.fields },
  handler: async (ctx, args) => {
    await requirePrivilege(ctx, "kpis:manage");
    checkDueFields(args);
    const { kpiId, ...fields } = args;
    await ctx.db.patch("kpis", kpiId, fields);
    return kpiId;
  },
});

export const archiveKpi = mutation({
  args: { kpiId: v.id("kpis") },
  handler: async (ctx, args) => {
    await requirePrivilege(ctx, "kpis:manage");
    await ctx.db.patch("kpis", args.kpiId, { isActive: false });
    return args.kpiId;
  },
});

export type KpiLogStatus = "done" | "missed" | "neglected" | "pending";

type ClassifyFields = {
  cadence?: "daily" | "weekly" | "monthly";
  dueWeekday?: number;
  dueMonthDay?: number;
  windowEnd?: string;
};

/**
 * Read-time status of one checklist item on one log day. `date >= todayKey`
 * means the day is not over yet, so an unchecked item can still be done.
 * Hard due points (instance date, weekly dueWeekday, monthly dueMonthDay,
 * windowEnd) that passed unchecked are "missed"; items checkable anytime in
 * their period that were never checked are "neglected".
 */
// ponytail: past days are reconstructed from the CURRENT checklist — no daily
// snapshot exists, so renamed/deleted items drift. Add a per-day checklist
// snapshot table if that ever matters.
export function classifyItem(
  item: (ClassifyFields & { carryOver?: boolean }) | null,
  completed: boolean,
  date: string,
  todayKey: string,
): KpiLogStatus {
  if (completed) return "done";
  if (date >= todayKey) return "pending";
  // null item = kpiInstances row; its date is the hard due point.
  if (item === null) return "missed";
  // Carried-over instances are still completable, never missed.
  if (item.carryOver) return "pending";
  if (item.dueWeekday !== undefined || item.dueMonthDay !== undefined) {
    return "missed";
  }
  if (item.windowEnd) return "missed";
  return "neglected";
}

type StaffLogItem = {
  kind: "preset" | "instance";
  title: string;
  cadence?: "daily" | "weekly" | "monthly";
  points: number;
  status: KpiLogStatus;
  completedAt: number | null;
};

export const staffLog = query({
  args: { userId: v.string(), from: v.string(), to: v.string() },
  handler: async (ctx, args) => {
    const caller = await readId(ctx);
    if (!caller) throw new Error("Authentication required.");
    const fromMs = Date.parse(`${args.from}T00:00:00+01:00`);
    const toMs = Date.parse(`${args.to}T00:00:00+01:00`);
    if (Number.isNaN(fromMs) || Number.isNaN(toMs) || fromMs > toMs) {
      throw new Error("Invalid date range.");
    }
    const daysAsc: string[] = [];
    for (
      let ms = fromMs;
      ms <= toMs && daysAsc.length < MAX_RANGE_DAYS;
      ms += 86400000
    ) {
      daysAsc.push(dayKey(lagosParts(ms)));
    }
    const daySet = new Set(daysAsc);
    const todayKey = dayKeyOf(lagosDay(Date.now()));
    const kpis = await ctx.db
      .query("kpis")
      .filter((q) => q.eq(q.field("isActive"), true))
      .collect();

    // Start 31 days early so weekly/monthly completions whose period covers
    // the first range days are still found (periodKey always matches the
    // completion date's period, so the widened fetch cannot overreach).
    const completions = (
      await ctx.db
        .query("kpiCompletions")
        .withIndex("by_completed_at", (q) =>
          q
            .gte("completedAt", fromMs - 31 * 86400000)
            .lte("completedAt", toMs + 86400000 - 1),
        )
        .collect()
    ).filter((c) => c.completedBy === args.userId);
    const presetDone = new Map<string, number>();
    const instanceDone = new Map<string, number>();
    for (const c of completions) {
      if (c.kpiId) presetDone.set(`${c.kpiId}|${c.periodKey}`, c.completedAt);
      if (c.instanceId) {
        instanceDone.set(`${c.instanceId}|${c.periodKey}`, c.completedAt);
      }
    }
    const liveByDay = new Map<string, number>();
    for (const c of completions) {
      const date = dayKey(lagosParts(c.completedAt));
      if (daySet.has(date)) {
        liveByDay.set(date, (liveByDay.get(date) ?? 0) + c.pointsEarned);
      }
    }

    const days = [];
    for (const date of daysAsc) {
      const day = lagosDayFromKey(date);
      const stored = await ctx.db
        .query("kpiDailyScores")
        .withIndex("by_date", (q) => q.eq("date", date))
        .first();
      const available =
        stored?.available ?? (await availableForDay(ctx, kpis, date, day));
      const earned = stored?.earned[args.userId] ?? liveByDay.get(date) ?? 0;

      const items: StaffLogItem[] = [];
      const parts = { ...day, hhmm: "00:00" };
      for (const kpi of kpis) {
        if (!isDue(kpi, day)) continue;
        const periodKey = periodKeyFor(kpi.cadence, parts);
        const completedAt = presetDone.get(`${kpi._id}|${periodKey}`);
        items.push({
          kind: "preset",
          title: kpi.title,
          cadence: kpi.cadence,
          points: kpi.points,
          status: classifyItem(kpi, completedAt !== undefined, date, todayKey),
          completedAt: completedAt ?? null,
        });
      }
      const instances = await ctx.db
        .query("kpiInstances")
        .withIndex("by_date", (q) => q.eq("date", date))
        .collect();
      for (const inst of instances) {
        const completedAt = instanceDone.get(`${inst._id}|${date}`);
        items.push({
          kind: "instance",
          title: inst.title,
          points: inst.points,
          status: classifyItem(
            inst.carryOver ? { carryOver: true } : null,
            completedAt !== undefined,
            date,
            todayKey,
          ),
          completedAt: completedAt ?? null,
        });
      }
      const order: Record<KpiLogStatus, number> = {
        done: 0,
        missed: 1,
        neglected: 2,
        pending: 3,
      };
      items.sort((a, b) => order[a.status] - order[b.status]);
      days.push({ date, earned, available, items });
    }
    return { userId: args.userId, days: days.reverse() };
  },
});

export const performance = query({
  args: { from: v.string(), to: v.string() },
  handler: async (ctx, args) => {
    const caller = await readId(ctx);
    if (!caller) throw new Error("Authentication required.");
    const fromMs = Date.parse(`${args.from}T00:00:00+01:00`);
    const toMs = Date.parse(`${args.to}T00:00:00+01:00`);
    if (Number.isNaN(fromMs) || Number.isNaN(toMs) || fromMs > toMs) {
      throw new Error("Invalid date range.");
    }
    const days: string[] = [];
    for (
      let ms = fromMs;
      ms <= toMs && days.length < MAX_RANGE_DAYS;
      ms += 86400000
    ) {
      days.push(dayKey(lagosParts(ms)));
    }
    const kpis = await ctx.db
      .query("kpis")
      .filter((q) => q.eq(q.field("isActive"), true))
      .collect();

    const completions = await ctx.db
      .query("kpiCompletions")
      .withIndex("by_completed_at", (q) =>
        q.gte("completedAt", fromMs).lte("completedAt", toMs + 86400000 - 1),
      )
      .collect();

    const earnedByUser: Record<string, number> = {};
    const daily: {
      date: string;
      earned: Record<string, number>;
      available: number;
    }[] = [];
    const byDay = new Map<string, number>();
    for (const date of days) {
      const day = lagosDayFromKey(date);
      const available = await availableForDay(ctx, kpis, date, day);
      const stored = await ctx.db
        .query("kpiDailyScores")
        .withIndex("by_date", (q) => q.eq("date", date))
        .first();
      if (stored) {
        byDay.set(date, daily.length);
        daily.push({
          date,
          earned: stored.earned,
          available: stored.available,
        });
        for (const [userId, pts] of Object.entries(stored.earned)) {
          earnedByUser[userId] = (earnedByUser[userId] ?? 0) + pts;
        }
        continue;
      }
      byDay.set(date, daily.length);
      daily.push({ date, earned: {}, available });
    }
    // Closed days are frozen; live completions only feed open days.
    const closed = await closedDates(ctx, days);
    for (const completion of completions) {
      const dayIndex = byDay.get(dayKey(lagosParts(completion.completedAt)));
      if (dayIndex === undefined) continue;
      const dayBucket = daily[dayIndex];
      if (closed.has(dayBucket.date)) continue;
      dayBucket.earned[completion.completedBy] =
        (dayBucket.earned[completion.completedBy] ?? 0) +
        completion.pointsEarned;
      earnedByUser[completion.completedBy] =
        (earnedByUser[completion.completedBy] ?? 0) + completion.pointsEarned;
    }
    const availableTotal = daily.reduce((s, d) => s + d.available, 0);
    const leaderboard = Object.entries(earnedByUser)
      .map(([userId, earned]) => ({
        userId,
        earned,
        available: availableTotal,
        pct: availableTotal > 0 ? (earned / availableTotal) * 100 : 0,
      }))
      .sort((a, b) => b.pct - a.pct || b.earned - a.earned);
    return { daily, leaderboard, availableTotal };
  },
});

const FIRST_VISIT_POINTS = 5;
const FREE_DRINK_POINTS = 3;
const SILENT_SUBSCRIBER_POINTS = 5;
/** A monthly subscriber with no visit for this many days is flagged. */
export const SILENT_SUBSCRIBER_DAYS = 14;
/** At most this many silent-subscriber tasks are spawned per scan. */
export const SILENT_SUBSCRIBER_DAILY_LIMIT = 3;

type VisitAccess = { kind?: string; planId?: string };

type FirstVisitInput = { name: string; earnedFreeDrink: boolean };

type SilentSubscriberInput = { name: string; contact?: string };

const dynamicTemplates = {
  "first-visit": (input: FirstVisitInput) => {
    const { name, earnedFreeDrink } = input;
    // Free drink is a perk for the first time a customer actually pays
    // (any plan except hourly). Hourly payers and free visits don't get it.
    const tasks = [
      {
        title: `Ask ${name} how their experience was and if we can help make them comfortable before they leave`,
        points: FIRST_VISIT_POINTS,
      },
    ];
    if (earnedFreeDrink) {
      tasks.push({
        title: `Offer ${name} a free drink of choice`,
        points: FREE_DRINK_POINTS,
      });
    }
    return tasks;
  },
  "silent-subscriber": (input: SilentSubscriberInput) => {
    const { name, contact } = input;
    const who = contact ? `${name} (${contact})` : name;
    return [
      {
        title: `Reach out to ${who} — monthly subscriber not seen in ${SILENT_SUBSCRIBER_DAYS} days`,
        points: SILENT_SUBSCRIBER_POINTS,
      },
    ];
  },
};

const WELCOME_GIFT_POINTS = 5;

export type DynamicEvent =
  | { kind: "first-visit"; userId: string }
  | { kind: "first-full-payment"; userId: string }
  | { kind: "silent-subscriber"; userId: string };

export const dynamicEventValidator = v.union(
  v.object({
    kind: v.literal("first-visit"),
    userId: v.string(),
  }),
  v.object({
    kind: v.literal("first-full-payment"),
    userId: v.string(),
  }),
  v.object({
    kind: v.literal("silent-subscriber"),
    userId: v.string(),
  }),
);

/** Dispatcher for event-triggered KPIs. Add a case + template per trigger. */
export async function spawnDynamicKpis(
  ctx: MutationCtx,
  event: DynamicEvent,
): Promise<void> {
  const profile = await ctx.db
    .query("profile")
    .withIndex("by_user_id", (q) => q.eq("id", event.userId))
    .first();
  const fullName = profile && `${profile.firstName} ${profile.lastName}`.trim();
  const name = fullName || "our guest";

  if (event.kind === "first-full-payment") {
    // Once per customer, ever: one lookup across all dates. kpiInstances is
    // small (a handful of staff tasks per day), so a scan beats an index.
    // ponytail: add a by-customerId index if the table grows past ~10k.
    const alreadyGifted = await ctx.db
      .query("kpiInstances")
      .filter((q) => q.eq(q.field("customerId"), event.userId))
      .filter((q) => q.eq(q.field("carryOver"), true))
      .first();
    if (alreadyGifted) return;

    await ctx.db.insert("kpiInstances", {
      title: `Give ${name} their welcome gift`,
      customerId: event.userId,
      points: WELCOME_GIFT_POINTS,
      date: dayKeyOf(lagosDay(Date.now())),
      createdAt: Date.now(),
      carryOver: true,
    });
    return;
  }

  if (event.kind === "silent-subscriber") {
    const today = dayKeyOf(lagosDay(Date.now()));
    const alreadySpawned = await ctx.db
      .query("kpiInstances")
      .withIndex("by_date", (q) => q.eq("date", today))
      .filter((q) => q.eq(q.field("customerId"), event.userId))
      .first();
    if (alreadySpawned) return;

    const contact = profile?.phoneNumber ?? profile?.email;
    const tasks = dynamicTemplates["silent-subscriber"]({ name, contact });
    for (const task of tasks) {
      await ctx.db.insert("kpiInstances", {
        title: task.title,
        customerId: event.userId,
        points: task.points,
        date: today,
        createdAt: Date.now(),
      });
    }
    return;
  }

  const visits = await ctx.db
    .query("daily_register")
    .withIndex("user", (q) => q.eq("userId", event.userId))
    .take(2);
  if (visits.length !== 1) return;

  const today = dayKeyOf(lagosDay(Date.now()));
  const alreadySpawned = await ctx.db
    .query("kpiInstances")
    .withIndex("by_date", (q) => q.eq("date", today))
    .filter((q) => q.eq(q.field("customerId"), event.userId))
    .first();
  if (alreadySpawned) return;

  const firstVisitAccess = visits[0].access as VisitAccess;
  const earnedFreeDrink =
    firstVisitAccess.kind === "paid" && firstVisitAccess.planId !== "hourly";
  const firstVisitTasks = dynamicTemplates["first-visit"]({
    name,
    earnedFreeDrink,
  });
  for (const task of firstVisitTasks) {
    await ctx.db.insert("kpiInstances", {
      title: task.title,
      customerId: event.userId,
      points: task.points,
      date: today,
      createdAt: Date.now(),
    });
  }
}

export const onDynamicEvent = internalMutation({
  args: { event: dynamicEventValidator },
  handler: async (ctx, args) => {
    await spawnDynamicKpis(ctx, args.event);
  },
});

/**
 * Daily scan: flag active monthly subscribers whose latest visit is older
 * than SILENT_SUBSCRIBER_DAYS (or who never visited). At most
 * SILENT_SUBSCRIBER_DAILY_LIMIT flags per scan, longest-silent first. A
 * customer stays flagged until they visit again: any task for them dated
 * after their last visit day suppresses re-flagging, so contacted
 * customers do not reappear day after day.
 */
export const scanSilentSubscribers = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const today = dayKeyOf(lagosDay(now));
    const cutoff = now - SILENT_SUBSCRIBER_DAYS * 86400000;
    const bookings = await ctx.db
      .query("bookings")
      .withIndex("by_duration", (q) => q.eq("durationType", "month"))
      .filter((q) => q.eq(q.field("status"), "confirmed"))
      .collect();
    const active = bookings.filter(
      (b) => b.startDate <= today && today <= b.endDate,
    );
    const userIds = [...new Set(active.map((b) => b.userId))];
    const candidates: { userId: string; lastVisitMs: number }[] = [];
    for (const userId of userIds) {
      const lastVisit = await ctx.db
        .query("daily_register")
        .withIndex("user", (q) => q.eq("userId", userId))
        .order("desc")
        .first();
      const at = lastVisit ? Date.parse(lastVisit.timestamp) : NaN;
      // ponytail: unparseable timestamp is treated as never visited — any
      // prior flag then suppresses until a parseable visit lands.
      const lastVisitMs = Number.isFinite(at) ? at : 0;
      if (lastVisitMs >= cutoff) continue;

      // Already flagged since their last visit? Wait for them to come back.
      const priorTasks = await ctx.db
        .query("kpiInstances")
        .filter((q) => q.eq(q.field("customerId"), userId))
        .collect();
      const lastVisitDay = lastVisitMs ? dayKeyOf(lagosDay(lastVisitMs)) : "";
      if (priorTasks.some((i) => i.date > lastVisitDay)) continue;

      candidates.push({ userId, lastVisitMs });
    }
    candidates.sort(
      (a, b) =>
        a.lastVisitMs - b.lastVisitMs || a.userId.localeCompare(b.userId),
    );
    for (const { userId } of candidates.slice(
      0,
      SILENT_SUBSCRIBER_DAILY_LIMIT,
    )) {
      await spawnDynamicKpis(ctx, { kind: "silent-subscriber", userId });
    }
  },
});

async function closeKpiDay(ctx: MutationCtx, date: string): Promise<void> {
  const { fromMs, toMs } = dayBounds(date);
  const day = lagosDay(fromMs);
  const kpis = await ctx.db
    .query("kpis")
    .filter((q) => q.eq(q.field("isActive"), true))
    .collect();
  const available = await availableForDay(ctx, kpis, date, day);
  const earned: Record<string, number> = {};
  const completions = await ctx.db
    .query("kpiCompletions")
    .withIndex("by_completed_at", (q) =>
      q.gte("completedAt", fromMs).lte("completedAt", toMs),
    )
    .collect();
  for (const completion of completions) {
    earned[completion.completedBy] =
      (earned[completion.completedBy] ?? 0) + completion.pointsEarned;
  }
  const existingScore = await ctx.db
    .query("kpiDailyScores")
    .withIndex("by_date", (q) => q.eq("date", date))
    .first();
  if (existingScore) {
    await ctx.db.patch(existingScore._id, { available, earned });
  } else {
    await ctx.db.insert("kpiDailyScores", { date, available, earned });
  }
}

export const closeKpiDayJob = internalMutation({
  args: { day: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const date = args.day ?? dayKeyOf(lagosDay(Date.now() - 86400000));
    await closeKpiDay(ctx, date);
  },
});
