import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const eventStatus = v.union(
  v.literal("draft"),
  v.literal("published"),
  v.literal("archived"),
);

export const applicationStatus = v.union(
  v.literal("new"),
  v.literal("chatted"),
  v.literal("confirmed"),
  v.literal("skipped"),
  v.literal("waitlisted"),
);

export const paymentStatus = v.union(
  v.literal("not_required"),
  v.literal("unpaid"),
  v.literal("paid"),
  v.literal("waived"),
);

export const eventFields = {
  slug: v.string(),
  title: v.string(),
  /** Short public blurb used in link previews and event listings. */
  description: v.optional(v.string()),
  kind: v.union(v.literal("course"), v.literal("meetup")),
  status: eventStatus,
  /** Start and end of the event as unix ms timestamps. */
  startsAt: v.number(),
  endsAt: v.number(),
  timezone: v.string(),
  venue: v.string(),
  mapUrl: v.optional(v.string()),
  /** Applications close at this timestamp (ms). */
  applyDeadline: v.number(),
  /** Attendance options; fee in naira (0 = free). */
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
  /** Local hour (0-23) automated reminders fire at. */
  reminderHourLocal: v.optional(v.number()),
  /** Optional per-stage copy overrides for the 2d/1d reminders. */
  reminderCopy: v.optional(
    v.object({
      twoDays: v.optional(v.string()),
      oneDay: v.optional(v.string()),
    }),
  ),
  /** Code-defined form schema and layout keys (no form builder in v1). */
  schemaKey: v.string(),
  layoutKey: v.string(),
  instructorIds: v.array(v.string()),
  /** App storage id of the uploaded OG image (validated by the app layer). */
  ogImageId: v.optional(v.string()),
};

const events = defineTable({
  ...eventFields,
  /** Last deliberately published copy; edits stay in draft fields above. */
  publishedSnapshot: v.optional(v.object(eventFields)),
  publishedVersion: v.optional(v.number()),
  publishedAt: v.optional(v.number()),
})
  .index("by_slug", ["slug"])
  .index("by_status", ["status"]);

export const applicationFields = {
  eventId: v.id("events"),
  optionKey: v.string(),
  name: v.string(),
  /** E.164 normalised by the app layer before reaching here. */
  phone: v.string(),
  email: v.optional(v.string()),
  /** Answers to the event's code-defined form fields, keyed by field key. */
  answers: v.record(v.string(), v.union(v.string(), v.boolean())),
  status: applicationStatus,
  paymentStatus,
  /** Clerk identity of the signed-in applicant, set server-side when present. */
  userTokenId: v.optional(v.string()),
};

const eventApplications = defineTable(applicationFields)
  .index("by_event_and_phone", ["eventId", "phone"])
  .index("by_event_and_email", ["eventId", "email"])
  .index("by_event_and_option", ["eventId", "optionKey"])
  .index("by_event_and_status", ["eventId", "status"]);

export default defineSchema({ events, eventApplications });
