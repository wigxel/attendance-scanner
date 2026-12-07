import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import { ageRange, blenderLevel, mode, status } from "./schema";

type Application = Doc<"applications">;

// Course application store. The owning app validates business rules
// (deadline, phone format) before calling `submit`; this component only owns
// the durable rows: insert, read, review state.

const submitArgs = {
  name: v.string(),
  phone: v.string(),
  email: v.optional(v.string()),
  city: v.string(),
  ageRange,
  mode,
  hasLaptop: v.boolean(),
  canInstall: v.boolean(),
  blenderLevel,
};

export const submit = mutation({
  args: submitArgs,
  handler: async (
    ctx,
    args,
  ): Promise<{ id: Id<"applications">; duplicate: boolean }> => {
    const existing = await ctx.db
      .query("applications")
      .withIndex("by_phone", (q) => q.eq("phone", args.phone))
      .first();

    if (existing) return { id: existing._id, duplicate: true };

    const id = await ctx.db.insert("applications", {
      ...args,
      status: "new",
    });

    return { id, duplicate: false };
  },
});

export const list = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args): Promise<Application[]> => {
    return await ctx.db
      .query("applications")
      .order("desc")
      .take(args.limit ?? 200);
  },
});

// Applications hold seats (all except `skipped`); used by the landing page's
// "seats left" line. The table is bounded by design, so a plain read-behind-
// take beats wiring up a counter or the aggregate component.
// ponytail: bounded take(500) scan; swap for a counter if the table outgrows it
export const seatCounts = query({
  args: {},
  handler: async (ctx): Promise<{ physical: number; virtual: number }> => {
    const rows = await ctx.db.query("applications").take(500);

    const counts = { physical: 0, virtual: 0 };
    for (const row of rows) {
      if (row.status === "skipped") continue;
      counts[row.mode]++;
    }
    return counts;
  },
});

export const setStatus = mutation({
  args: { id: v.id("applications"), status },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, { status: args.status });
  },
});
