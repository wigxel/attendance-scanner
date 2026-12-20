import { authTables } from "@convex-dev/auth/server";
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import {
  accessPlanStruct,
  checkInModeValidator,
  durationTypeConvexSchema,
  featureRequestStatus,
  guestTypeValidator,
  paymentChannelValidator,
} from "./shared";

const accessPlans = defineTable({
  key: v.string(),
  name: v.string(),
  price: v.number(),
  no_of_days: v.number(),
  description: v.string(),
  features: v.array(v.string()),
}).index("plan_key", ["key"]);

// Admin-editable catalogue of access-plan features. `name` is the value stored
// in `accessPlans.features`; the rest is display metadata.
const planFeatures = defineTable({
  name: v.string(),
  label: v.string(),
  description: v.string(),
  category: v.string(),
  isActive: v.boolean(),
})
  .index("by_name", ["name"])
  .index("by_active", ["isActive"]);

const daily_register = defineTable({
  userId: v.string(), // v.id("profile"),
  timestamp: v.string(),
  source: v.literal("web"),
  device: v.object({
    browser: v.string(),
    name: v.string(),
    visitorId: v.string(),
  }),
  access: accessPlanStruct,
  admitted_by: v.string(), // v.id("profile"),
  ticketId: v.optional(v.id("tickets")),
  checkedout_at: v.optional(v.string()), // ISO timestamp
  method: v.optional(v.union(v.literal("one-tap"), v.literal("qr"))),
  /**
   * Present only when this visit was a guest visit. The presence of this
   * field *is* the guest flag — there is no separate boolean to fall out of
   * sync with it. `hostUserId` is the `profile`.`id` of the customer being
   * visited.
   */
  visiting: v.optional(
    v.object({
      hostUserId: v.string(),
      guestType: v.optional(guestTypeValidator),
    }),
  ),
})
  .index("admitted_by", ["admitted_by"])
  .index("unique_visitor", ["device.visitorId"])
  .index("access_plan", ["access.kind"])
  .index("user", ["userId"])
  .index("by_ticket", ["ticketId"])
  .index("by_host", ["visiting.hostUserId"])
  .index("by_timestamp", ["timestamp"]);

const featureRequest = defineTable({
  userId: v.string(), // v.id("profile"),
  title: v.string(),
  description: v.string(),
  status: featureRequestStatus,
  comment: v.optional(v.string()),
})
  .index("user_id", ["userId"])
  .index("by_status", ["status"]);

const profile = defineTable({
  id: v.string(),
  firstName: v.string(),
  lastName: v.string(),
  phoneNumber: v.optional(v.string()),
  email: v.optional(v.string()),
  occupation: v.union(v.id("occupations"), v.literal("None")),
  /** @deprecated No longer needed. use ACL utils */
  role: v.optional(v.string()),
  /** Per-customer override. Falls back to `config.default_check_in_mode`. */
  checkInMode: v.optional(checkInModeValidator),
  /** Birthday as an "MM-DD" string; "02-29" is stored directly. */
  birthday: v.optional(v.string()),
})
  .index("occupation", ["occupation"])
  .index("by_user_id", ["id"])
  .index("by_email", ["email"]);

//schema for occupations
const occupations = defineTable({
  name: v.string(),
  description: v.optional(v.string()),
  createdAt: v.number(),
  updatedAt: v.number(),
}).index("name", ["name"]);

const featureVotes = defineTable({
  entityId: v.string(),
  value: v.number(),
  userId: v.string(),
})
  .index("user_id", ["userId"])
  .index("request", ["entityId"]);

const seats = defineTable({
  seatNumber: v.number(),
  isBooked: v.boolean(),
  createdAt: v.number(),
}).index("by_seat_number", ["seatNumber"]);

const bookings = defineTable({
  userId: v.string(),
  seatIds: v.array(v.id("seats")),
  duration: v.number(),
  startDate: v.string(),
  endDate: v.string(),
  durationType: durationTypeConvexSchema,
  planKey: v.optional(v.string()),
  pricePerSeat: v.number(),
  amount: v.number(),
  status: v.union(
    v.literal("pending"),
    v.literal("confirmed"),
    v.literal("cancelled"),
    v.literal("expired"),
    v.literal("used-up"),
  ),
  paymentReference: v.optional(v.string()),
  channel: v.optional(paymentChannelValidator),
  created_by: v.optional(v.string()),
  createdAt: v.number(),
  updatedAt: v.number(),
})
  .index("user_id", ["userId"])
  .index("by_status", ["status"])
  .index("by_payment_reference", ["paymentReference"])
  .index("by_duration", ["durationType"])
  .index("by_startDate", ["startDate"]);

const bookedSeats = defineTable({
  bookingId: v.id("bookings"),
  seatId: v.union(v.id("seats"), v.literal("unassigned")),
  status: v.union(
    v.literal("pending"),
    v.literal("confirmed"),
    v.literal("cancelled"),
    v.literal("expired"),
    v.literal("used-up"),
  ),
})
  .index("by_seat_and_status", ["seatId", "status"])
  .index("by_status", ["status"])
  .index("by_booking", ["bookingId"]);

const tickets = defineTable({
  bookingId: v.id("bookings"),
  seatId: v.union(v.id("seats"), v.literal("unassigned")),
  holderUserId: v.optional(v.string()), // null if unclaimed
  status: v.union(v.literal("reserved"), v.literal("claimed")),
  claimedAt: v.optional(v.number()),
})
  .index("by_booking", ["bookingId"])
  .index("by_holder", ["holderUserId"])
  .index("by_booking_and_holder", ["bookingId", "holderUserId"]);

// The schema is normally optional, but Convex Auth
// requires indexes defined on `authTables`.
// The schema provides more precise TypeScript types.
const dailyAttendanceMetrics = defineTable({
  date: v.string(),
  totalUsers: v.number(),
}).index("by_date", ["date"]);

const dailyCashPayments = defineTable({
  date: v.number(),
  count: v.number(),
  total: v.number(),
}).index("by_date", ["date"]);

const metricKinds = v.union(
  v.literal("totalCustomers"),
  v.literal("newCustomers"),
  v.literal("activeCustomers"),
  v.literal("repeatCustomerRate"),
  v.literal("avgVisitsPerCustomer"),
  v.literal("lapsedCustomers"),
);

const app_metrics = defineTable({
  date: v.string(),
  category: v.literal("customer"),
  kind: metricKinds,
  value: v.number(),
}).index("by_date_category_kind", ["date", "category", "kind"]);

const app_metrics_top_customers = defineTable({
  date: v.string(),
  userId: v.string(),
  visits: v.number(),
}).index("by_date", ["date"]);

/**
 * Generic key/value configuration store.
 * Used to persist backfill state and other runtime flags.
 *
 * Known keys:
 * - `processing_backfill`    – "true" while a backfill job is running
 * - `last_processed_backfill` – last successfully processed date (yyyy-MM-dd)
 */
const config = defineTable({
  key: v.string(),
  value: v.string(),
}).index("by_key", ["key"]);

const auditLog = defineTable({
  action: v.string(),
  actorId: v.string(),
  targetId: v.optional(v.string()),
  targetType: v.optional(v.string()),
  metadata: v.optional(v.string()),
  timestamp: v.number(),
})
  .index("by_action", ["action"])
  .index("by_actor", ["actorId"])
  .index("by_target", ["targetId"])
  .index("by_timestamp", ["timestamp"]);

const ratings = defineTable({
  userId: v.string(),
  score: v.number(),
  presets: v.array(v.string()),
  comment: v.optional(v.string()),
  createdAt: v.string(),
}).index("user_id", ["userId"]);

const kpiCadence = v.union(
  v.literal("daily"),
  v.literal("weekly"),
  v.literal("monthly"),
);

const kpis = defineTable({
  title: v.string(),
  description: v.optional(v.string()),
  cadence: kpiCadence,
  audience: v.union(v.literal("day"), v.literal("night"), v.literal("all")),
  /** Weekly KPIs: 0=Monday..6=Sunday; hidden until this day each week. */
  dueWeekday: v.optional(v.number()),
  /** Monthly KPIs: 1..31; hidden until this day each month (clamped). */
  dueMonthDay: v.optional(v.number()),
  points: v.number(),
  isActive: v.boolean(),
  /** HH:mm in Africa/Lagos; absent = checkable anytime in the period. */
  windowStart: v.optional(v.string()),
  /** HH:mm in Africa/Lagos; absent = checkable anytime in the period. */
  windowEnd: v.optional(v.string()),
});

const kpiCompletions = defineTable({
  kpiId: v.optional(v.id("kpis")),
  instanceId: v.optional(v.id("kpiInstances")),
  periodKey: v.string(),
  completedBy: v.string(),
  completedAt: v.number(),
  pointsEarned: v.number(),
})
  .index("by_period", ["periodKey"])
  .index("by_kpi_period_user", ["kpiId", "periodKey", "completedBy"])
  .index("by_instance_period_user", ["instanceId", "periodKey", "completedBy"])
  .index("by_completed_at", ["completedAt"]);

const kpiDailyScores = defineTable({
  date: v.string(),
  available: v.number(),
  earned: v.record(v.string(), v.number()),
}).index("by_date", ["date"]);

const kpiInstances = defineTable({
  title: v.string(),
  customerId: v.string(),
  points: v.number(),
  /** Lagos yyyy-MM-dd; completable that day only. */
  date: v.string(),
  createdAt: v.number(),
  /** Survives past its date until completed (e.g. the welcome gift). */
  carryOver: v.optional(v.boolean()),
}).index("by_date", ["date"]);

// Browser web-push subscriptions (PWA). One row per browser endpoint;
// subscribe upserts by endpoint. `recipientKey` (`user:<id>`) is absent on
// rows stored before it existed — those still receive broadcast deliveries.
const pushSubscriptions = defineTable({
  endpoint: v.string(),
  p256dh: v.string(),
  auth: v.string(),
  recipientKey: v.optional(v.string()),
  createdAt: v.number(),
})
  .index("by_endpoint", ["endpoint"])
  .index("by_recipient_key", ["recipientKey"]);

// Multi-event signup system (attendance-scanner-m6yf). An event is a dated
// cohort/meetup with its own attendance options and capacity policy; the
// 3D crash course will migrate onto these tables from the courseSignups
// component once the admin UI reaches parity.
const events = defineTable({
  slug: v.string(),
  title: v.string(),
  kind: v.union(v.literal("course"), v.literal("meetup")),
  status: v.union(
    v.literal("draft"),
    v.literal("published"),
    v.literal("archived"),
  ),
  /** Free-form date label shown to applicants, e.g. "Mon 21 – Tue 22 Dec". */
  dates: v.string(),
  timeLabel: v.string(),
  timezone: v.string(),
  venue: v.string(),
  mapUrl: v.optional(v.string()),
  /** Applications close at this timestamp (ms). */
  applyDeadline: v.number(),
  /** Attendance options; fee in kobo-free naira (0 = free). */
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
})
  .index("by_slug", ["slug"])
  .index("by_status", ["status"]);

const eventApplications = defineTable({
  eventId: v.id("events"),
  optionKey: v.string(),
  name: v.string(),
  // E.164 normalised by the app layer before reaching here.
  phone: v.string(),
  email: v.optional(v.string()),
  /** Answers to the event's code-defined form fields, keyed by field key. */
  answers: v.record(v.string(), v.union(v.string(), v.boolean())),
  status: v.union(
    v.literal("new"),
    v.literal("chatted"),
    v.literal("confirmed"),
    v.literal("skipped"),
    v.literal("waitlisted"),
  ),
  paymentStatus: v.union(
    v.literal("not_required"),
    v.literal("unpaid"),
    v.literal("paid"),
    v.literal("waived"),
  ),
  /** Clerk identity of the signed-in applicant, set server-side when present. */
  userTokenId: v.optional(v.string()),
})
  .index("by_event_and_phone", ["eventId", "phone"])
  .index("by_event_and_email", ["eventId", "email"])
  .index("by_event_and_option", ["eventId", "optionKey"])
  .index("by_event_and_status", ["eventId", "status"]);

export default defineSchema({
  // preserve the users table because of migration from Convex Auth -> Clerk Auth.
  users: authTables.users,
  events,
  eventApplications,
  daily_register,
  profile,
  featureRequest,
  accessPlans,
  planFeatures,
  occupations,
  featureVotes,
  dailyAttendanceMetrics,
  dailyCashPayments,
  seats,
  bookings,
  bookedSeats,
  tickets,
  app_metrics,
  app_metrics_top_customers,
  config,
  auditLog,
  ratings,
  kpis,
  kpiCompletions,
  kpiInstances,
  kpiDailyScores,
  pushSubscriptions,
});
