import { ConvexError, v } from "convex/values";
import {
  type ApplicationStatus,
  appStatusesFor,
  defaultAppStatusFor,
  defaultPaymentStatusFor,
  EVENT_PRIVILEGES,
  SEAT_HOLDING_STATUSES,
} from "../lib/events";
import { normalizePhone } from "../lib/phone.helpers";
import { api } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { mutation, query } from "./_generated/server";
import { requirePrivilege } from "./acl";
import { readId } from "./myFunctions";

// Multi-event signup system. Events are dated cohorts/meetups with their own
// attendance options and capacity policy; applications hang off them. The
// 3D crash course still runs on the courseSignups component until this
// system reaches UI parity (see attendance-scanner-m6yf).

const eventDoc = v.object({
  slug: v.string(),
  title: v.string(),
  kind: v.union(v.literal("course"), v.literal("meetup")),
  status: v.union(
    v.literal("draft"),
    v.literal("published"),
    v.literal("archived"),
  ),
  dates: v.string(),
  timeLabel: v.string(),
  timezone: v.string(),
  venue: v.string(),
  mapUrl: v.optional(v.string()),
  applyDeadline: v.number(),
  options: v.array(
    v.object({
      key: v.string(),
      label: v.string(),
      capacity: v.number(),
      fee: v.number(),
    }),
  ),
  capacityPolicy: v.union(
    v.literal("allow"),
    v.literal("block"),
    v.literal("waitlist"),
  ),
  reminderHourLocal: v.optional(v.number()),
  reminderCopy: v.optional(
    v.object({
      twoDays: v.optional(v.string()),
      oneDay: v.optional(v.string()),
    }),
  ),
  schemaKey: v.string(),
  layoutKey: v.string(),
  instructorIds: v.array(v.string()),
});

async function requireManage(ctx: MutationCtx | QueryCtx) {
  await requirePrivilege(ctx, EVENT_PRIVILEGES.manage);
}

/** Review access: events:review, or events:view restricted to assigned events. */
async function requireReviewer(
  ctx: MutationCtx | QueryCtx,
  eventId?: Id<"events">,
) {
  const caller = await readId(ctx);
  if (!caller) throw new ConvexError("Authentication required.");
  const review = await ctx.runQuery(api.acl.hasPrivilege, {
    privilege: EVENT_PRIVILEGES.review,
  });
  if (review.valid) return;
  const view = await ctx.runQuery(api.acl.hasPrivilege, {
    privilege: EVENT_PRIVILEGES.view,
  });
  if (!view.valid) {
    throw new ConvexError("You do not have access to event applications.");
  }
  const event = eventId ? await ctx.db.get("events", eventId) : null;
  if (!event?.instructorIds.includes(caller)) {
    throw new ConvexError("You are not an instructor on this event.");
  }
}

export const createEvent = mutation({
  args: {
    event: v.object({
      ...eventDoc.fields,
      status: v.optional(eventDoc.fields.status),
    }),
  },
  handler: async (ctx, { event }) => {
    await requireManage(ctx);
    const slug = event.slug.trim().toLowerCase();
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
      throw new ConvexError(
        "Slug must be lowercase words separated by dashes.",
      );
    }
    if (
      await ctx.db
        .query("events")
        .withIndex("by_slug", (q) => q.eq("slug", slug))
        .unique()
    ) {
      throw new ConvexError("An event with this slug already exists.");
    }
    return await ctx.db.insert("events", {
      ...event,
      slug,
      status: event.status ?? "draft",
      timezone: event.timezone || "Africa/Lagos",
    });
  },
});

export const updateEvent = mutation({
  args: { id: v.id("events"), event: eventDoc },
  handler: async (ctx, { id, event }) => {
    await requireManage(ctx);
    const current = await ctx.db.get("events", id);
    if (!current) throw new ConvexError("Event not found.");
    if (current.status !== "draft" && event.slug !== current.slug) {
      throw new ConvexError("Slug is locked once an event is published.");
    }
    await ctx.db.replace("events", id, event);
  },
});

export const setEventStatus = mutation({
  args: {
    id: v.id("events"),
    status: v.union(
      v.literal("draft"),
      v.literal("published"),
      v.literal("archived"),
    ),
  },
  handler: async (ctx, { id, status }) => {
    await requireManage(ctx);
    await ctx.db.patch("events", id, { status });
  },
});

/** Admin listing for the events management page. */
export const listEvents = query({
  args: {},
  handler: async (ctx): Promise<Doc<"events">[]> => {
    const caller = await readId(ctx);
    if (!caller) throw new ConvexError("Authentication required.");
    const manage = await ctx.runQuery(api.acl.hasPrivilege, {
      privilege: EVENT_PRIVILEGES.manage,
    });
    const view = await ctx.runQuery(api.acl.hasPrivilege, {
      privilege: EVENT_PRIVILEGES.view,
    });
    if (!manage.valid && !view.valid) {
      throw new ConvexError("You do not have access to events.");
    }
    const all = await ctx.db.query("events").take(200);
    // Instructors (view-only) see just their assigned events.
    if (!manage.valid) {
      return all.filter((event) => event.instructorIds.includes(caller));
    }
    return all;
  },
});

/** Public read for the /events/[slug] page: published events only. */
export const getPublishedEvent = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }): Promise<Doc<"events"> | null> => {
    const event = await ctx.db
      .query("events")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();
    if (event?.status !== "published") return null;
    return event;
  },
});

/** Seats held on an option: applications that are not skipped or waitlisted. */
async function seatsTaken(
  ctx: MutationCtx,
  eventId: Id<"events">,
  optionKey: string,
) {
  const rows = await ctx.db
    .query("eventApplications")
    .withIndex("by_event_and_option", (q) =>
      q.eq("eventId", eventId).eq("optionKey", optionKey),
    )
    .take(1000);
  return rows.filter((row) =>
    (SEAT_HOLDING_STATUSES as string[]).includes(row.status),
  ).length;
}

export const applyToEvent = mutation({
  args: {
    slug: v.string(),
    optionKey: v.string(),
    name: v.string(),
    phone: v.string(),
    email: v.optional(v.string()),
    answers: v.optional(v.record(v.string(), v.union(v.string(), v.boolean()))),
  },
  handler: async (
    ctx,
    args,
  ): Promise<{
    id: string;
    status: ApplicationStatus;
    waitlisted: boolean;
  }> => {
    const event = await ctx.db
      .query("events")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .unique();
    if (event?.status !== "published") {
      throw new ConvexError("This event is not open for applications.");
    }
    if (Date.now() > event.applyDeadline) {
      throw new ConvexError("Applications have closed for this event.");
    }

    const option = event.options.find((o) => o.key === args.optionKey);
    if (!option) throw new ConvexError("Pick a valid attendance option.");

    const email = args.email?.trim().toLowerCase() || undefined;
    if (event.kind === "meetup" && !email) {
      throw new ConvexError("Email is required for meetups.");
    }

    const phone = normalizePhone(args.phone);
    if (!phone) throw new ConvexError("Enter a valid WhatsApp number.");
    if (!args.name.trim()) throw new ConvexError("Enter your name.");

    // Per-event duplicate check: same phone OR same email already applied.
    const dupPhone = await ctx.db
      .query("eventApplications")
      .withIndex("by_event_and_phone", (q) =>
        q.eq("eventId", event._id).eq("phone", phone),
      )
      .first();
    if (dupPhone)
      throw new ConvexError("You have already applied for this event.");
    if (email) {
      const dupEmail = await ctx.db
        .query("eventApplications")
        .withIndex("by_event_and_email", (q) =>
          q.eq("eventId", event._id).eq("email", email),
        )
        .first();
      if (dupEmail) {
        throw new ConvexError("You have already applied for this event.");
      }
    }

    const taken = await seatsTaken(ctx, event._id, option.key);
    const full = taken >= option.capacity;
    let status = defaultAppStatusFor(event.kind);
    if (full) {
      if (event.capacityPolicy === "block") {
        throw new ConvexError("This attendance option is full.");
      }
      if (event.capacityPolicy === "waitlist") status = "waitlisted";
      // "allow" overbooks on purpose.
    }

    const identity = await ctx.auth.getUserIdentity();

    const id = await ctx.db.insert("eventApplications", {
      eventId: event._id,
      optionKey: option.key,
      name: args.name.trim(),
      phone,
      email,
      answers: args.answers ?? {},
      status,
      paymentStatus: defaultPaymentStatusFor(option.fee),
      userTokenId: identity?.tokenIdentifier,
    });

    return { id, status, waitlisted: status === "waitlisted" };
  },
});

export const listEventApplications = query({
  args: { eventId: v.id("events") },
  handler: async (ctx, { eventId }): Promise<Doc<"eventApplications">[]> => {
    await requireReviewer(ctx, eventId);
    return await ctx.db
      .query("eventApplications")
      .withIndex("by_event_and_status", (q) => q.eq("eventId", eventId))
      .take(1000);
  },
});

export const setApplicationStatus = mutation({
  args: {
    id: v.id("eventApplications"),
    status: v.union(
      v.literal("new"),
      v.literal("chatted"),
      v.literal("confirmed"),
      v.literal("skipped"),
      v.literal("waitlisted"),
    ),
  },
  handler: async (ctx, { id, status }) => {
    const application = await ctx.db.get("eventApplications", id);
    if (!application) throw new ConvexError("Application not found.");
    const event = await ctx.db.get("events", application.eventId);
    if (!event) throw new ConvexError("Event not found.");
    await requireReviewer(ctx, event._id);
    // Statuses are kind-specific: meetups have no "chatted" review stage.
    if (!(appStatusesFor(event.kind) as readonly string[]).includes(status)) {
      throw new ConvexError(`Status "${status}" is not valid for this event.`);
    }
    await ctx.db.patch("eventApplications", id, { status });
  },
});

export const setPaymentStatus = mutation({
  args: {
    id: v.id("eventApplications"),
    paymentStatus: v.union(
      v.literal("not_required"),
      v.literal("unpaid"),
      v.literal("paid"),
      v.literal("waived"),
    ),
  },
  handler: async (ctx, { id, paymentStatus }) => {
    const application = await ctx.db.get("eventApplications", id);
    if (!application) throw new ConvexError("Application not found.");
    await requireReviewer(ctx, application.eventId);
    await ctx.db.patch("eventApplications", id, { paymentStatus });
  },
});
