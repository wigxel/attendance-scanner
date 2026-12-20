import { ConvexError, v } from "convex/values";
import { COURSE, COURSE_STATUS } from "../lib/course-signups";
import { normalizePhone } from "../lib/phone.helpers";
import { api, components, internal } from "./_generated/api";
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

// Queues reminder emails to confirmed applicants with an email address, using
// the in-person or online template for their seat. The Port Harcourt-local
// day in the dedupe key makes a repeat click a no-op while still allowing an
// intentional reminder on another day.
export const sendReminderEmails = mutation({
  args: {},
  handler: async (
    ctx,
  ): Promise<{ queued: number; duplicates: number; withoutEmail: number }> => {
    await requireReviewer(ctx);
    const applications = (await ctx.runQuery(
      components.courseSignups.index.list,
      {},
    )) as Doc<"applications">[];
    const day = new Date().toLocaleDateString("en-CA", {
      timeZone: "Africa/Lagos",
    });

    let queued = 0;
    let duplicates = 0;
    let withoutEmail = 0;

    for (const application of applications) {
      if (application.status !== "confirmed") continue;
      const email = application.email?.trim();
      if (!email) {
        withoutEmail++;
        continue;
      }

      const firstName =
        application.name.trim().split(/\s+/)[0] || application.name;
      const template =
        application.mode === "physical"
          ? "reminder-in-person"
          : "reminder-online";
      const result = (await ctx.runMutation(internal.notifications.send, {
        recipientKey: `course:${application._id}`,
        email,
        channels: ["email"],
        title: "Reminder: your course starts tomorrow",
        body: "Your course starts tomorrow. See you soon, The InSpace team.",
        template,
        templateData: { firstName },
        dedupeKey: `course-reminder:${COURSE.slug}:${day}:${application._id}`,
      })) as { queued: string[]; skipped: string[] };

      queued += result.queued.length;
      if (result.skipped.includes("duplicate")) duplicates++;
    }

    return { queued, duplicates, withoutEmail };
  },
});
