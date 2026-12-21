import { v } from "convex/values";
import type { PaymentStatus } from "../lib/events";
import { components } from "./_generated/api";
import { internalMutation } from "./_generated/server";
import { dayKeyOf, lagosDay } from "./kpis";

const DEMO_APPLICANTS = [
  {
    name: "Ada Wokoma",
    phone: "+2348030000001",
    email: "ada@example.com",
    ageRange: "18-24",
    city: "Port Harcourt",
    blenderLevel: "basics",
    hasLaptop: true,
    canInstall: true,
  },
  {
    name: "Tunde Bakare",
    phone: "+2348030000002",
    email: "tunde@example.com",
    ageRange: "25-34",
    city: "Lagos",
    blenderLevel: "none",
    hasLaptop: true,
    canInstall: false,
  },
  {
    name: "Ngozi Okafor",
    phone: "+2348030000003",
    email: "ngozi@example.com",
    ageRange: "18-24",
    city: "Abuja",
    blenderLevel: "model",
    hasLaptop: true,
    canInstall: true,
  },
  {
    name: "Emeka Nwosu",
    phone: "+2348030000004",
    email: undefined,
    ageRange: "35+",
    city: "Port Harcourt",
    blenderLevel: "none",
    hasLaptop: false,
    canInstall: false,
  },
  {
    name: "Zainab Musa",
    phone: "+2348030000005",
    email: "zainab@example.com",
    ageRange: "16-17",
    city: "Kano",
    blenderLevel: "basics",
    hasLaptop: true,
    canInstall: true,
  },
  {
    name: "Femi Adeyemi",
    phone: "+2348030000006",
    email: "femi@example.com",
    ageRange: "25-34",
    city: "Ibadan",
    blenderLevel: "none",
    hasLaptop: true,
    canInstall: true,
  },
] as const;

const COURSE_SEED_STATUSES = [
  "new",
  "chatted",
  "confirmed",
  "confirmed",
  "skipped",
  "waitlisted",
] as const;

const MEETUP_SEED_STATUSES = [
  "confirmed",
  "confirmed",
  "confirmed",
  "skipped",
  "confirmed",
  "waitlisted",
] as const;

/**
 * Seeds demo event applications so the admin Applications table and detail
 * page have data to show. Pass `eventSlug` to target an existing event, or
 * leave it empty to use the newest event (creating a published demo event if
 * none exist). Idempotent per sample phone number.
 */
export const seedEventApplications = internalMutation({
  args: {
    dryRun: v.optional(v.boolean()),
    eventSlug: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const dryRun = args.dryRun ?? true;
    let event = args.eventSlug
      ? await ctx.runQuery(components.eventService.index.getEventBySlug, {
          slug: args.eventSlug,
        })
      : ((
          await ctx.runQuery(components.eventService.index.listEvents, {})
        )[0] ?? null);

    if (args.eventSlug && !event) {
      return { message: `No event found with slug "${args.eventSlug}".` };
    }

    if (!event) {
      const startsAt = Date.now() + 14 * 24 * 60 * 60 * 1000;
      const endsAt = startsAt + 2 * 24 * 60 * 60 * 1000;
      const content = {
        slug: "demo-design-course",
        title: "Demo Design Course",
        description:
          "Two days of hands-on 3D design practice in Port Harcourt.",
        kind: "course" as const,
        startsAt,
        endsAt,
        timezone: "Africa/Lagos",
        venue: "InSpace HQ, Port Harcourt",
        mapUrl: "/shortlinks/map",
        applyDeadline: startsAt - 24 * 60 * 60 * 1000,
        options: [
          { key: "onsite", label: "In person", capacity: 20, fee: 0 },
          { key: "online", label: "Online", capacity: 100, fee: 5000 },
        ],
        capacityPolicy: "allow" as const,
        reminderHourLocal: 18,
        schemaKey: "3d-crash-course",
        layoutKey: "3d-crash-course",
        instructorIds: [],
      };
      if (dryRun) {
        return {
          message:
            "Dry run: no events exist, would create a demo event and seed 6 applications. Pass dryRun: false to insert.",
        };
      }
      const id = await ctx.runMutation(
        components.eventService.index.insertEvent,
        {
          event: {
            ...content,
            status: "published",
            publishedSnapshot: { ...content, status: "published" },
            publishedVersion: 1,
            publishedAt: Date.now(),
          },
        },
      );
      event = await ctx.runQuery(components.eventService.index.getEvent, {
        id,
      });
    }

    if (!event) {
      return { message: "Could not create the demo event." };
    }

    const optionKeys = event.options.map(
      (option: { key: string }) => option.key,
    );
    const statuses =
      event.kind === "meetup" ? MEETUP_SEED_STATUSES : COURSE_SEED_STATUSES;
    const toInsert = [];

    for (const [index, applicant] of DEMO_APPLICANTS.entries()) {
      const existing = await ctx.runQuery(
        components.eventService.index.findApplicationByPhone,
        { eventId: event._id, phone: applicant.phone },
      );
      if (existing) continue;

      const optionKey =
        optionKeys[index % Math.max(optionKeys.length, 1)] ?? "general";
      const option = event.options.find(
        (entry: { key: string; fee: number }) => entry.key === optionKey,
      );
      const status = statuses[index % statuses.length] ?? "new";
      const paymentStatus: PaymentStatus =
        option && option.fee > 0
          ? index % 2 === 0
            ? "unpaid"
            : "paid"
          : "not_required";

      const answers: Record<string, string | boolean> = {
        ageRange: applicant.ageRange,
      };
      if (event.schemaKey === "3d-crash-course") {
        answers.city = applicant.city;
        answers.blenderLevel = applicant.blenderLevel;
        answers.hasLaptop = applicant.hasLaptop;
        answers.canInstall = applicant.canInstall;
      }
      toInsert.push({
        eventId: event._id,
        optionKey,
        name: applicant.name,
        phone: applicant.phone,
        ...(applicant.email ? { email: applicant.email } : {}),
        answers,
        status,
        paymentStatus,
      });
    }

    if (dryRun) {
      return {
        message: `Dry run: would seed ${toInsert.length} applications for "${event.title}" (${event.slug}). Pass dryRun: false to insert.`,
        eventId: event._id,
        eventSlug: event.slug,
      };
    }

    const ids = [];
    for (const application of toInsert) {
      ids.push(
        await ctx.runMutation(components.eventService.index.insertApplication, {
          application,
        }),
      );
    }

    return {
      message: `Seeded ${ids.length} applications for "${event.title}" (${event.slug}).`,
      eventId: event._id,
      eventSlug: event.slug,
      ids,
    };
  },
});

/** CLI entry point: `npx convex run seed:seedEventRoles`. */
export const seedEventRoles = internalMutation({
  args: {},
  handler: async (ctx) => {
    return await ctx.runMutation(components.wigxel_acl.seed.seedEventRoles, {});
  },
});

// Seed tool for manually testing dynamic (priority) tasks.
// internalMutation: never called by app code; run it from the CLI
// (`npx convex run seed:seedKpiInstances '{"dryRun":false}'`), which targets
// the deployment your CLI points at. Idempotent per day: skips when the
// target date already has instances.

export const seedKpiInstances = internalMutation({
  args: {
    dryRun: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const date = dayKeyOf(lagosDay(Date.now()));
    const existing = await ctx.db
      .query("kpiInstances")
      .withIndex("by_date", (q) => q.eq("date", date))
      .collect();
    if (existing.length > 0) {
      return {
        message: `Already have ${existing.length} instance(s) for ${date}.`,
      };
    }
    const tasks = [
      {
        title: "Reset the front-door scanner",
        customerId: "test-cust-1",
        points: 3,
      },
      {
        title: "Stock the guest welcome packs",
        customerId: "test-cust-2",
        points: 2,
      },
    ];
    if (args.dryRun ?? true) {
      return {
        message: `Dry run: would seed ${tasks.length} dynamic tasks for ${date}. Pass dryRun: false to insert.`,
        tasks,
      };
    }
    const ids = [];
    for (const t of tasks) {
      ids.push(
        await ctx.db.insert("kpiInstances", {
          ...t,
          date,
          createdAt: Date.now(),
        }),
      );
    }
    return { message: `Seeded ${ids.length} dynamic tasks for ${date}.`, ids };
  },
});
