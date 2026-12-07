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

export const setStatus = mutation({
  args: { id: v.id("applications"), status },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, { status: args.status });
  },
});
