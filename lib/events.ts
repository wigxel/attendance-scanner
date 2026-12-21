/**
 * Shared vocabulary for the multi-event signup system, read by Convex
 * functions, admin UI and public forms so status sets and privilege names
 * are defined exactly once.
 */
export const EVENT_KINDS = ["course", "meetup"] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

export const EVENT_STATUSES = ["draft", "published", "archived"] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

/** Applications statuses per event kind. Meetups have no review stages. */
export const COURSE_APP_STATUSES = [
  "new",
  "chatted",
  "confirmed",
  "skipped",
  "waitlisted",
] as const;
export const MEETUP_APP_STATUSES = [
  "confirmed",
  "skipped",
  "waitlisted",
] as const;
export type ApplicationStatus =
  | (typeof COURSE_APP_STATUSES)[number]
  | (typeof MEETUP_APP_STATUSES)[number];

export const appStatusesFor = (
  kind: EventKind,
): readonly ApplicationStatus[] =>
  kind === "course" ? COURSE_APP_STATUSES : MEETUP_APP_STATUSES;

/** Default status a fresh application lands in: meetups RSVP straight to confirmed. */
export const defaultAppStatusFor = (kind: EventKind): ApplicationStatus =>
  kind === "meetup" ? "confirmed" : "new";

export const CAPACITY_POLICIES = ["allow", "block", "waitlist"] as const;
export type CapacityPolicy = (typeof CAPACITY_POLICIES)[number];

/** Default capacity policy per kind: courses overbook, meetups turn people away. */
export const defaultCapacityPolicyFor = (kind: EventKind): CapacityPolicy =>
  kind === "meetup" ? "block" : "allow";

export const PAYMENT_STATUSES = [
  "not_required",
  "unpaid",
  "paid",
  "waived",
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

/** Default payment status for an attendance option: paid options start unpaid. */
export const defaultPaymentStatusFor = (fee: number): PaymentStatus =>
  fee > 0 ? "unpaid" : "not_required";

/** Statuses that hold one of an option's seats. Waitlisted does not. */
export const SEAT_HOLDING_STATUSES: readonly ApplicationStatus[] = [
  "new",
  "chatted",
  "confirmed",
];

export const EVENT_PRIVILEGES = {
  manage: "events:manage",
  review: "events:review",
  notify: "events:notify",
  view: "events:view",
} as const;

/** Events default to Lagos time; reminders fire at this local hour. */
export const DEFAULT_EVENT_TIMEZONE = "Africa/Lagos";
export const DEFAULT_REMINDER_HOUR = 18;

export const EVENT_KIND_LABELS: Record<EventKind, string> = {
  course: "Course",
  meetup: "Meetup",
};

export const EVENT_STATUS_LABELS: Record<EventStatus, string> = {
  draft: "Draft",
  published: "Published",
  archived: "Archived",
};

export const CAPACITY_POLICY_LABELS: Record<CapacityPolicy, string> = {
  allow: "Allow overbooking",
  block: "Block when full",
  waitlist: "Waitlist when full",
};

export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  new: "New",
  chatted: "Chatted",
  confirmed: "Confirmed",
  skipped: "Skipped",
  waitlisted: "Waitlisted",
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  not_required: "Not required",
  unpaid: "Unpaid",
  paid: "Paid",
  waived: "Waived",
};

/** Hard cap for OG/meta descriptions before platforms truncate them. */
export const OG_DESCRIPTION_MAX_LENGTH = 155;

/** Shared event-form boundary limits, enforced in the form and Convex. */
export const EVENT_LIMITS = {
  titleMax: 80,
  slugMax: 80,
  venueMax: 120,
  reminderCopyMax: 280,
  optionKeyMax: 30,
  optionLabelMax: 40,
  minOptions: 1,
  maxOptions: 10,
  minCapacity: 1,
  maxCapacity: 5_000,
  minFee: 0,
  maxFee: 5_000_000,
} as const;

/** Attendance option key: lowercase letters/digits/dashes, starts with a letter. */
export const OPTION_KEY_PATTERN = /^[a-z][a-z0-9-]*$/;
export const OPTION_KEY_MESSAGE =
  "Use lowercase letters, digits or dashes, starting with a letter";

/** Derives a URL slug (lowercase words joined by dashes) from an event title. */
export function slugifyEventTitle(title: string): string {
  return title
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
