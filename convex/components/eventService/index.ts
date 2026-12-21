import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import {
  applicationFields,
  applicationStatus,
  eventFields,
  eventStatus,
  paymentStatus,
} from "./schema";

// Durable event and application store. The owning app enforces privileges,
// validation, publish rules and file storage; this component owns the rows.

const eventRecord = v.object({
  ...eventFields,
  publishedSnapshot: v.optional(v.object(eventFields)),
  publishedVersion: v.optional(v.number()),
  publishedAt: v.optional(v.number()),
});

const applicationRecord = v.object(applicationFields);

export const listEvents = query({
  args: {},
  handler: async (ctx): Promise<Doc<"events">[]> => {
    return await ctx.db.query("events").order("desc").take(200);
  },
});

export const getEvent = query({
  args: { id: v.id("events") },
  handler: async (ctx, { id }): Promise<Doc<"events"> | null> => {
    return await ctx.db.get("events", id);
  },
});

export const getEventBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }): Promise<Doc<"events"> | null> => {
    return await ctx.db
      .query("events")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();
  },
});

export const insertEvent = mutation({
  args: { event: eventRecord },
  handler: async (ctx, { event }) => {
    return await ctx.db.insert("events", event);
  },
});

export const replaceEvent = mutation({
  args: { id: v.id("events"), event: eventRecord },
  handler: async (ctx, { id, event }) => {
    await ctx.db.replace("events", id, event);
  },
});

export const patchEventStatus = mutation({
  args: { id: v.id("events"), status: eventStatus },
  handler: async (ctx, { id, status }) => {
    await ctx.db.patch("events", id, { status });
  },
});

export const deleteEvent = mutation({
  args: { id: v.id("events") },
  handler: async (ctx, { id }) => {
    await ctx.db.delete("events", id);
  },
});

export const listApplicationsByEvent = query({
  args: { eventId: v.id("events") },
  handler: async (ctx, { eventId }): Promise<Doc<"eventApplications">[]> => {
    return await ctx.db
      .query("eventApplications")
      .withIndex("by_event_and_status", (q) => q.eq("eventId", eventId))
      .take(1000);
  },
});

export const getApplication = query({
  args: { id: v.id("eventApplications") },
  handler: async (ctx, { id }): Promise<Doc<"eventApplications"> | null> => {
    return await ctx.db.get("eventApplications", id);
  },
});

export const findApplicationByPhone = query({
  args: { eventId: v.id("events"), phone: v.string() },
  handler: async (ctx, { eventId, phone }) => {
    return await ctx.db
      .query("eventApplications")
      .withIndex("by_event_and_phone", (q) =>
        q.eq("eventId", eventId).eq("phone", phone),
      )
      .first();
  },
});

export const findApplicationByEmail = query({
  args: { eventId: v.id("events"), email: v.string() },
  handler: async (ctx, { eventId, email }) => {
    return await ctx.db
      .query("eventApplications")
      .withIndex("by_event_and_email", (q) =>
        q.eq("eventId", eventId).eq("email", email),
      )
      .first();
  },
});

export const findApplicationByOption = query({
  args: { eventId: v.id("events"), optionKey: v.string() },
  handler: async (ctx, { eventId, optionKey }) => {
    return await ctx.db
      .query("eventApplications")
      .withIndex("by_event_and_option", (q) =>
        q.eq("eventId", eventId).eq("optionKey", optionKey),
      )
      .first();
  },
});

export const findAnyApplication = query({
  args: { eventId: v.id("events") },
  handler: async (ctx, { eventId }) => {
    return await ctx.db
      .query("eventApplications")
      .withIndex("by_event_and_status", (q) => q.eq("eventId", eventId))
      .first();
  },
});

export const countSeatsTaken = query({
  args: { eventId: v.id("events"), optionKey: v.string() },
  handler: async (ctx, { eventId, optionKey }): Promise<number> => {
    const rows = await ctx.db
      .query("eventApplications")
      .withIndex("by_event_and_option", (q) =>
        q.eq("eventId", eventId).eq("optionKey", optionKey),
      )
      .take(1000);
    return rows.filter(
      (row) => row.status !== "skipped" && row.status !== "waitlisted",
    ).length;
  },
});

export const insertApplication = mutation({
  args: { application: applicationRecord },
  handler: async (ctx, { application }) => {
    return await ctx.db.insert("eventApplications", application);
  },
});

export const patchApplicationStatus = mutation({
  args: { id: v.id("eventApplications"), status: applicationStatus },
  handler: async (ctx, { id, status }) => {
    await ctx.db.patch("eventApplications", id, { status });
  },
});

export const patchApplicationPayment = mutation({
  args: { id: v.id("eventApplications"), paymentStatus },
  handler: async (ctx, { id, paymentStatus }) => {
    await ctx.db.patch("eventApplications", id, { paymentStatus });
  },
});
