import { ConvexError, v } from "convex/values";
import { COURSE, COURSE_STATUS } from "../lib/course-signups";
import { normalizePhone } from "../lib/phone.helpers";
import { api, components } from "./_generated/api";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { mutation, query } from "./_generated/server";
import type { Doc } from "./components/courseSignups/_generated/dataModel";

const CLOSED_MESSAGE = "Applications closed on 15 Dec.";

// App-facing API for the 3D crash course applications. Business rules live
// here (deadline, phone format, review permissions); the rows themselves are
// owned by the `courseSignups` component.

const applicationArgs = {
  name: v.string(),
  phone: v.string(),
  email: v.optional(v.string()),
  city: v.string(),
  ageRange: v.union(
    v.literal("16-17"),
    v.literal("18-24"),
    v.literal("25-34"),
    v.literal("35+"),
  ),
  mode: v.union(v.literal("physical"), v.literal("virtual")),
  hasLaptop: v.boolean(),
  canInstall: v.boolean(),
  blenderLevel: v.union(
    v.literal("none"),
    v.literal("basics"),
    v.literal("model"),
  ),
};

export const apply = mutation({
  args: applicationArgs,
  handler: async (ctx, args): Promise<{ id: string; duplicate: boolean }> => {
    if (Date.now() > COURSE.applyDeadline) {
      throw new ConvexError(CLOSED_MESSAGE);
    }

    const phone = normalizePhone(args.phone);
    if (!phone) {
      throw new ConvexError("Enter a valid WhatsApp number.");
    }

    return await ctx.runMutation(components.courseSignups.index.submit, {
      ...args,
      phone,
    });
  },
});

/**
 * Admin and manager reviewers only — the same two roles the admin layout
 * admits. Mirrors `authGuard` but accepts both context types.
 */
async function requireReviewer(ctx: MutationCtx | QueryCtx) {
  const profile = await ctx.runQuery(api.myFunctions.getProfile, {});
  if (!profile || !["admin", "manager"].includes(profile.role ?? "")) {
    throw new ConvexError("Only admins and managers can review applications.");
  }
  return profile;
}

export const listApplications = query({
  args: {},
  handler: async (ctx): Promise<Doc<"applications">[]> => {
    await requireReviewer(ctx);
    return await ctx.runQuery(components.courseSignups.index.list, {});
  },
});

// Public read: how many seats each mode's applications currently hold, so
// the landing page can show a live "seats left". No PII crosses this boundary.
export const seatCounts = query({
  args: {},
  handler: async (ctx): Promise<{ physical: number; virtual: number }> => {
    return await ctx.runQuery(components.courseSignups.index.seatCounts, {});
  },
});

export const setApplicationStatus = mutation({
  args: {
    id: v.string(),
    status: v.union(...COURSE_STATUS.map((s) => v.literal(s))),
  },
  handler: async (ctx, args) => {
    await requireReviewer(ctx);
    await ctx.runMutation(components.courseSignups.index.setStatus, args);
  },
});
