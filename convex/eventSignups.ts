import { ConvexError, v } from "convex/values";
import {
  type ApplicationStatus,
  appStatusesFor,
  defaultAppStatusFor,
  defaultPaymentStatusFor,
  EVENT_LIMITS,
  EVENT_PRIVILEGES,
  OG_DESCRIPTION_MAX_LENGTH,
  OPTION_KEY_MESSAGE,
  OPTION_KEY_PATTERN,
  SEAT_HOLDING_STATUSES,
} from "../lib/events";
import { normalizePhone } from "../lib/phone.helpers";
import { api, components } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { mutation, query } from "./_generated/server";
import { requirePrivilege } from "./acl";
import type { Doc } from "./components/eventService/_generated/dataModel";
import { readId } from "./myFunctions";

// App-facing API for the multi-event signup system. Events and applications
// live in the isolated `events` component; this wrapper owns recruiter
// privileges, business validation, publish snapshots and file storage.

const eventDoc = v.object({
  slug: v.string(),
  title: v.string(),
  description: v.optional(v.string()),
  kind: v.union(v.literal("course"), v.literal("meetup")),
  status: v.union(
    v.literal("draft"),
    v.literal("published"),
    v.literal("archived"),
  ),
  startsAt: v.number(),
  endsAt: v.number(),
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
  ogImageId: v.optional(v.id("_storage")),
});

async function requireManage(ctx: MutationCtx | QueryCtx) {
  await requirePrivilege(ctx, EVENT_PRIVILEGES.manage);
}

function assertValidSchedule(event: { startsAt: number; endsAt: number }) {
  if (event.endsAt <= event.startsAt) {
    throw new ConvexError("End date must be after start date.");
  }
}

function assertValidDescription(description: string | undefined) {
  if (description && description.trim().length > OG_DESCRIPTION_MAX_LENGTH) {
    throw new ConvexError(
      `Description must be ${OG_DESCRIPTION_MAX_LENGTH} characters or fewer.`,
    );
  }
}

function assertValidSlug(slug: string) {
  if (
    slug.length > EVENT_LIMITS.slugMax ||
    !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)
  ) {
    throw new ConvexError("Slug must be lowercase words separated by dashes.");
  }
}

function assertValidEventDetails(event: {
  title: string;
  venue: string;
  options: { key: string; label: string; capacity: number; fee: number }[];
  reminderHourLocal?: number;
  reminderCopy?: { twoDays?: string; oneDay?: string };
}) {
  const title = event.title.trim();
  if (!title || title.length > EVENT_LIMITS.titleMax) {
    throw new ConvexError(
      `Title must be 1–${EVENT_LIMITS.titleMax} characters.`,
    );
  }
  const venue = event.venue.trim();
  if (!venue || venue.length > EVENT_LIMITS.venueMax) {
    throw new ConvexError(
      `Venue must be 1–${EVENT_LIMITS.venueMax} characters.`,
    );
  }
  if (
    event.options.length < EVENT_LIMITS.minOptions ||
    event.options.length > EVENT_LIMITS.maxOptions
  ) {
    throw new ConvexError(
      `Add ${EVENT_LIMITS.minOptions}–${EVENT_LIMITS.maxOptions} attendance options.`,
    );
  }

  const keys = new Set<string>();
  for (const option of event.options) {
    if (
      option.key.length > EVENT_LIMITS.optionKeyMax ||
      !OPTION_KEY_PATTERN.test(option.key)
    ) {
      throw new ConvexError(`${OPTION_KEY_MESSAGE}.`);
    }
    if (keys.has(option.key)) {
      throw new ConvexError("Option keys must be unique.");
    }
    keys.add(option.key);
    if (
      !option.label.trim() ||
      option.label.trim().length > EVENT_LIMITS.optionLabelMax
    ) {
      throw new ConvexError(
        `Option labels must be 1–${EVENT_LIMITS.optionLabelMax} characters.`,
      );
    }
    if (
      !Number.isInteger(option.capacity) ||
      option.capacity < EVENT_LIMITS.minCapacity ||
      option.capacity > EVENT_LIMITS.maxCapacity
    ) {
      throw new ConvexError(
        `Option capacity must be ${EVENT_LIMITS.minCapacity}–${EVENT_LIMITS.maxCapacity}.`,
      );
    }
    if (
      !Number.isFinite(option.fee) ||
      option.fee < EVENT_LIMITS.minFee ||
      option.fee > EVENT_LIMITS.maxFee
    ) {
      throw new ConvexError(
        `Option fee must be ${EVENT_LIMITS.minFee}–${EVENT_LIMITS.maxFee}.`,
      );
    }
  }

  if (
    event.reminderHourLocal !== undefined &&
    (!Number.isInteger(event.reminderHourLocal) ||
      event.reminderHourLocal < 0 ||
      event.reminderHourLocal > 23)
  ) {
    throw new ConvexError("Reminder hour must be between 0 and 23.");
  }
  for (const copy of [
    event.reminderCopy?.twoDays,
    event.reminderCopy?.oneDay,
  ]) {
    if (copy && copy.length > EVENT_LIMITS.reminderCopyMax) {
      throw new ConvexError(
        `Reminder copy must be ${EVENT_LIMITS.reminderCopyMax} characters or fewer.`,
      );
    }
  }
}

async function assertValidOgImage(
  ctx: MutationCtx,
  storageId: Id<"_storage"> | undefined,
) {
  if (!storageId) return;
  const metadata = await ctx.db.system.get("_storage", storageId);
  if (!metadata) {
    throw new ConvexError("OG image not found. Upload it again.");
  }
  if (metadata.contentType && !metadata.contentType.startsWith("image/")) {
    throw new ConvexError("OG image must be an image file.");
  }
}

type EventContent = Omit<
  Doc<"events">,
  | "_id"
  | "_creationTime"
  | "status"
  | "publishedSnapshot"
  | "publishedVersion"
  | "publishedAt"
>;

/** Canonical draft content with undefined optional fields stripped. */
function eventContent(event: EventContent): EventContent {
  const content = {
    slug: event.slug,
    title: event.title,
    description: event.description,
    kind: event.kind,
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    timezone: event.timezone,
    venue: event.venue,
    mapUrl: event.mapUrl,
    applyDeadline: event.applyDeadline,
    options: event.options,
    capacityPolicy: event.capacityPolicy,
    reminderHourLocal: event.reminderHourLocal,
    reminderCopy: event.reminderCopy,
    schemaKey: event.schemaKey,
    layoutKey: event.layoutKey,
    instructorIds: event.instructorIds,
    ogImageId: event.ogImageId,
  };
  return JSON.parse(JSON.stringify(content)) as EventContent;
}

function snapshotFrom(event: EventContent) {
  return { ...eventContent(event), status: "published" as const };
}

function canonicalContent(event: EventContent): string {
  return JSON.stringify(eventContent(event));
}

function hasUnpublishedChanges(event: Doc<"events">): boolean {
  if (!event.publishedSnapshot) return true;
  return canonicalContent(event) !== canonicalContent(event.publishedSnapshot);
}

async function assertPublishable(
  ctx: MutationCtx,
  eventId: string | undefined,
  event: EventContent,
  previousSnapshot?: Doc<"events">["publishedSnapshot"],
) {
  const now = Date.now();
  if (event.startsAt <= now) {
    throw new ConvexError("Event start must be in the future to publish.");
  }
  if (event.applyDeadline <= now) {
    throw new ConvexError(
      "Application deadline must be in the future to publish.",
    );
  }
  if (event.applyDeadline > event.startsAt) {
    throw new ConvexError(
      "Application deadline must be on or before the start date.",
    );
  }
  if (!eventId) return;

  const nextKeys = new Set(event.options.map((option) => option.key));
  const candidateKeys = new Set([
    ...event.options.map((option) => option.key),
    ...(previousSnapshot?.options.map((option) => option.key) ?? []),
  ]);
  for (const key of candidateKeys) {
    if (nextKeys.has(key)) continue;
    const application = await ctx.runQuery(
      components.eventService.index.findApplicationByOption,
      { eventId, optionKey: key },
    );
    if (application) {
      throw new ConvexError(
        `Cannot remove or re-key option "${key}" because applications already use it.`,
      );
    }
  }
}

function withoutSystemFields<T extends object>(record: T): T {
  const {
    _id: _ignored,
    _creationTime: _alsoIgnored,
    ...rest
  } = record as T & {
    _id?: unknown;
    _creationTime?: unknown;
  };
  return rest as T;
}

function definedPublishedFields(
  event: Pick<
    Doc<"events">,
    "publishedSnapshot" | "publishedVersion" | "publishedAt"
  >,
) {
  const fields: {
    publishedSnapshot?: Doc<"events">["publishedSnapshot"];
    publishedVersion?: number;
    publishedAt?: number;
  } = {};
  if (event.publishedSnapshot) {
    fields.publishedSnapshot = event.publishedSnapshot;
  }
  if (event.publishedVersion !== undefined) {
    fields.publishedVersion = event.publishedVersion;
  }
  if (event.publishedAt !== undefined) {
    fields.publishedAt = event.publishedAt;
  }
  return fields;
}

/** Upload URL for an event OG image (5MB limit is enforced by the form). */
export const generateOgImageUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireManage(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});

/** Resolves an uploaded OG image storage id for the admin preview. */
export const getOgImageUrl = query({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    await requireManage(ctx);
    return await ctx.storage.getUrl(storageId);
  },
});

/** Review access: changing statuses or payment status needs events:review. */
async function requireReviewer(ctx: MutationCtx | QueryCtx) {
  await requirePrivilege(ctx, EVENT_PRIVILEGES.review);
}

/**
 * Roster read access: events:review, or events:view restricted to events the
 * caller instructs on. Instructors are read-only.
 */
async function requireRosterReader(
  ctx: MutationCtx | QueryCtx,
  eventId: string,
) {
  const caller = await readId(ctx);
  if (!caller) throw new ConvexError("Authentication required.");
  const manage = await ctx.runQuery(api.acl.hasPrivilege, {
    privilege: EVENT_PRIVILEGES.manage,
  });
  const review = await ctx.runQuery(api.acl.hasPrivilege, {
    privilege: EVENT_PRIVILEGES.review,
  });
  if (manage.valid || review.valid) return;
  const view = await ctx.runQuery(api.acl.hasPrivilege, {
    privilege: EVENT_PRIVILEGES.view,
  });
  if (!view.valid) {
    throw new ConvexError("You do not have access to event applications.");
  }
  const event = (await ctx.runQuery(components.eventService.index.getEvent, {
    id: eventId,
  })) as Doc<"events"> | null;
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
    assertValidSlug(slug);
    if (
      await ctx.runQuery(components.eventService.index.getEventBySlug, { slug })
    ) {
      throw new ConvexError("An event with this slug already exists.");
    }
    await assertValidSchedule(event);
    assertValidEventDetails(event);
    await assertValidDescription(event.description);
    await assertValidOgImage(ctx, event.ogImageId);
    const status = event.status ?? "draft";
    const merged = {
      ...event,
      slug,
      status,
      timezone: event.timezone || "Africa/Lagos",
    };
    if (status === "published") {
      await assertPublishable(ctx, undefined, merged);
    }
    const published =
      status === "published"
        ? {
            publishedSnapshot: snapshotFrom(merged),
            publishedVersion: 1,
            publishedAt: Date.now(),
          }
        : {};
    return await ctx.runMutation(components.eventService.index.insertEvent, {
      event: { ...merged, ...published },
    });
  },
});

export const updateEvent = mutation({
  args: { id: v.string(), event: eventDoc },
  handler: async (ctx, { id, event }) => {
    await requireManage(ctx);
    const current = (await ctx.runQuery(
      components.eventService.index.getEvent,
      {
        id,
      },
    )) as Doc<"events"> | null;
    if (!current) throw new ConvexError("Event not found.");
    const wasPublished =
      current.publishedVersion !== undefined ||
      current.publishedSnapshot !== undefined;
    if (event.slug !== current.slug) {
      throw new ConvexError("Slug is locked once an event is created.");
    }
    if (wasPublished && event.kind !== current.kind) {
      throw new ConvexError("Kind is locked once an event is published.");
    }
    assertValidSlug(event.slug);
    await assertValidSchedule(event);
    assertValidEventDetails(event);
    await assertValidDescription(event.description);
    await assertValidOgImage(ctx, event.ogImageId);

    const enteringPublished =
      event.status === "published" && current.status !== "published";
    if (enteringPublished) {
      await assertPublishable(ctx, id, event, current.publishedSnapshot);
    }
    const nextPublished = enteringPublished
      ? {
          publishedSnapshot: snapshotFrom(event),
          publishedVersion: (current.publishedVersion ?? 0) + 1,
          publishedAt: Date.now(),
        }
      : definedPublishedFields(current);

    await ctx.runMutation(components.eventService.index.replaceEvent, {
      id,
      event: withoutSystemFields({ ...event, ...nextPublished }),
    });

    const oldImage = current.ogImageId;
    const referencedImage = nextPublished.publishedSnapshot?.ogImageId;
    if (
      oldImage &&
      oldImage !== event.ogImageId &&
      oldImage !== referencedImage
    ) {
      await ctx.storage.delete(oldImage as Id<"_storage">);
    }
  },
});

export const setEventStatus = mutation({
  args: {
    id: v.string(),
    status: v.union(
      v.literal("draft"),
      v.literal("published"),
      v.literal("archived"),
    ),
  },
  handler: async (ctx, { id, status }) => {
    await requireManage(ctx);
    const event = (await ctx.runQuery(components.eventService.index.getEvent, {
      id,
    })) as Doc<"events"> | null;
    if (!event) throw new ConvexError("Event not found.");
    if (status !== "published") {
      await ctx.runMutation(components.eventService.index.patchEventStatus, {
        id,
        status,
      });
      return;
    }

    const oldSnapshotImage = event.publishedSnapshot?.ogImageId;
    assertValidSlug(event.slug);
    await assertValidSchedule(event);
    assertValidEventDetails(event);
    await assertValidDescription(event.description);
    await assertPublishable(ctx, id, event, event.publishedSnapshot);
    await ctx.runMutation(components.eventService.index.replaceEvent, {
      id,
      event: withoutSystemFields({
        ...event,
        status: "published" as const,
        publishedSnapshot: snapshotFrom(event),
        publishedVersion: (event.publishedVersion ?? 0) + 1,
        publishedAt: Date.now(),
      }),
    });
    if (oldSnapshotImage && oldSnapshotImage !== event.ogImageId) {
      await ctx.storage.delete(oldSnapshotImage as Id<"_storage">);
    }
  },
});

/** Hard delete is allowed only while no applications reference the event. */
export const deleteEvent = mutation({
  args: { id: v.string() },
  handler: async (ctx, { id }) => {
    await requireManage(ctx);
    const event = (await ctx.runQuery(components.eventService.index.getEvent, {
      id,
    })) as Doc<"events"> | null;
    if (!event) throw new ConvexError("Event not found.");
    const application = await ctx.runQuery(
      components.eventService.index.findAnyApplication,
      { eventId: id },
    );
    if (application) {
      throw new ConvexError(
        "Cannot delete an event that has applications. Archive it instead.",
      );
    }
    await ctx.runMutation(components.eventService.index.deleteEvent, { id });
    const images = [event.ogImageId, event.publishedSnapshot?.ogImageId].filter(
      (value): value is string => Boolean(value),
    );
    for (const image of new Set(images)) {
      await ctx.storage.delete(image as Id<"_storage">);
    }
  },
});

/** Users holding the instructor role, for assigning to events. */
export const listInstructors = query({
  args: {},
  handler: async (
    ctx,
  ): Promise<Array<{ id: string; name: string; email?: string }>> => {
    await requireManage(ctx);
    const identities = await ctx.runQuery(
      components.wigxel_acl.identities.listIdentitiesByRole,
      { roleName: "instructor" },
    );
    return await Promise.all(
      identities.map(async (entry: { identity: string }) => {
        const profile = await ctx.db
          .query("profile")
          .withIndex("by_user_id", (q) => q.eq("id", entry.identity))
          .unique();
        const name = profile
          ? `${profile.firstName} ${profile.lastName}`.trim()
          : entry.identity;
        return { id: entry.identity, name, email: profile?.email };
      }),
    );
  },
});

/** Admin listing for the events management page. */
export const listEvents = query({
  args: {},
  handler: async (
    ctx,
  ): Promise<Array<Doc<"events"> & { hasUnpublishedChanges: boolean }>> => {
    const caller = await readId(ctx);
    if (!caller) throw new ConvexError("Authentication required.");
    const manage = await ctx.runQuery(api.acl.hasPrivilege, {
      privilege: EVENT_PRIVILEGES.manage,
    });
    const review = await ctx.runQuery(api.acl.hasPrivilege, {
      privilege: EVENT_PRIVILEGES.review,
    });
    const view = await ctx.runQuery(api.acl.hasPrivilege, {
      privilege: EVENT_PRIVILEGES.view,
    });
    if (!manage.valid && !review.valid && !view.valid) {
      throw new ConvexError("You do not have access to events.");
    }
    const all = (await ctx.runQuery(
      components.eventService.index.listEvents,
      {},
    )) as Doc<"events">[];
    // Instructors (view-only, not reviewers/managers) see just their assigned events.
    const visible =
      !manage.valid && !review.valid
        ? all.filter((event) => event.instructorIds.includes(caller))
        : all;
    return visible.map((event) => ({
      ...event,
      hasUnpublishedChanges: hasUnpublishedChanges(event),
    }));
  },
});

/** Public read for the /events/[slug] page: last published snapshot only. */
export const getPublishedEvent = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }): Promise<Doc<"events"> | null> => {
    const event = (await ctx.runQuery(
      components.eventService.index.getEventBySlug,
      {
        slug,
      },
    )) as Doc<"events"> | null;
    if (event?.status !== "published" || !event.publishedSnapshot) return null;
    return {
      ...event.publishedSnapshot,
      _id: event._id,
      _creationTime: event._creationTime,
    };
  },
});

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
    const event = (await ctx.runQuery(
      components.eventService.index.getEventBySlug,
      {
        slug: args.slug,
      },
    )) as Doc<"events"> | null;
    if (!event || event.status !== "published" || !event.publishedSnapshot) {
      throw new ConvexError("This event is not open for applications.");
    }
    const published = event.publishedSnapshot;
    if (Date.now() > published.applyDeadline) {
      throw new ConvexError("Applications have closed for this event.");
    }

    const option = published.options.find((o) => o.key === args.optionKey);
    if (!option) throw new ConvexError("Pick a valid attendance option.");

    const email = args.email?.trim().toLowerCase() || undefined;
    if (published.kind === "meetup" && !email) {
      throw new ConvexError("Email is required for meetups.");
    }

    const phone = normalizePhone(args.phone);
    if (!phone) throw new ConvexError("Enter a valid WhatsApp number.");
    if (!args.name.trim()) throw new ConvexError("Enter your name.");

    // Per-event duplicate check: same phone OR same email already applied.
    const dupPhone = await ctx.runQuery(
      components.eventService.index.findApplicationByPhone,
      { eventId: event._id, phone },
    );
    if (dupPhone)
      throw new ConvexError("You have already applied for this event.");
    if (email) {
      const dupEmail = await ctx.runQuery(
        components.eventService.index.findApplicationByEmail,
        { eventId: event._id, email },
      );
      if (dupEmail) {
        throw new ConvexError("You have already applied for this event.");
      }
    }

    const taken = (await ctx.runQuery(
      components.eventService.index.countSeatsTaken,
      {
        eventId: event._id,
        optionKey: option.key,
      },
    )) as number;
    const full = taken >= option.capacity;
    let status = defaultAppStatusFor(published.kind);
    if (full) {
      if (published.capacityPolicy === "block") {
        throw new ConvexError("This attendance option is full.");
      }
      if (published.capacityPolicy === "waitlist") status = "waitlisted";
      // "allow" overbooks on purpose.
    }

    const identity = await ctx.auth.getUserIdentity();
    const userTokenId = identity?.tokenIdentifier;

    const id = await ctx.runMutation(
      components.eventService.index.insertApplication,
      {
        application: {
          eventId: event._id,
          optionKey: option.key,
          name: args.name.trim(),
          phone,
          ...(email ? { email } : {}),
          answers: args.answers ?? {},
          status,
          paymentStatus: defaultPaymentStatusFor(option.fee),
          ...(userTokenId ? { userTokenId } : {}),
        },
      },
    );

    return { id: String(id), status, waitlisted: status === "waitlisted" };
  },
});

export const listEventApplications = query({
  args: { eventId: v.string() },
  handler: async (ctx, { eventId }): Promise<Doc<"eventApplications">[]> => {
    await requireRosterReader(ctx, eventId);
    return (await ctx.runQuery(
      components.eventService.index.listApplicationsByEvent,
      { eventId },
    )) as Doc<"eventApplications">[];
  },
});

export const setApplicationStatus = mutation({
  args: {
    id: v.string(),
    status: v.union(
      v.literal("new"),
      v.literal("chatted"),
      v.literal("confirmed"),
      v.literal("skipped"),
      v.literal("waitlisted"),
    ),
  },
  handler: async (ctx, { id, status }) => {
    const application = (await ctx.runQuery(
      components.eventService.index.getApplication,
      { id },
    )) as Doc<"eventApplications"> | null;
    if (!application) throw new ConvexError("Application not found.");
    const event = (await ctx.runQuery(components.eventService.index.getEvent, {
      id: application.eventId,
    })) as Doc<"events"> | null;
    if (!event) throw new ConvexError("Event not found.");
    await requireReviewer(ctx);
    // Statuses are kind-specific: meetups have no "chatted" review stage.
    const kind = event.publishedSnapshot?.kind ?? event.kind;
    if (!(appStatusesFor(kind) as readonly string[]).includes(status)) {
      throw new ConvexError(`Status "${status}" is not valid for this event.`);
    }
    await ctx.runMutation(
      components.eventService.index.patchApplicationStatus,
      {
        id,
        status,
      },
    );
  },
});

export const setPaymentStatus = mutation({
  args: {
    id: v.string(),
    paymentStatus: v.union(
      v.literal("not_required"),
      v.literal("unpaid"),
      v.literal("paid"),
      v.literal("waived"),
    ),
  },
  handler: async (ctx, { id, paymentStatus }) => {
    const application = await ctx.runQuery(
      components.eventService.index.getApplication,
      { id },
    );
    if (!application) throw new ConvexError("Application not found.");
    await requireReviewer(ctx);
    await ctx.runMutation(
      components.eventService.index.patchApplicationPayment,
      {
        id,
        paymentStatus,
      },
    );
  },
});
