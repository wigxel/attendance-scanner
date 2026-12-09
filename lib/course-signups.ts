/**
 * Shared constants for the /events/3d-crash-course application flow. Read by
 * both the landing page and the Convex `events` wrapper, so the deadline the
 * server enforces is the same one the page displays.
 */
export const COURSE = {
  slug: "3d-crash-course",
  title: "Product Campaign Animation in an AI Age",
  dates: "Mon 21 – Tue 22 Dec, 2026",
  time: "10:00 – 16:00 daily",
  venue: "InSpace HQ, 71 Rumuokuta Road, SAMSUNG Plaza, Mgbuoba, Port Harcourt",
  mapUrl:
    "https://www.google.com/maps/search/?api=1&query=71%20Rumuokuta%20Road%20Mgbuoba%20Obio%2FAkpor%20Port%20Harcourt",
  physicalSeats: 20,
  virtualSeats: 100,
  /** ₦ per virtual seat, collected over a payment link after confirmation. */
  virtualFeeNaira: 3000,
  /** Applications close 15 Dec 23:59 WAT. */
  applyDeadline: new Date("2026-12-15T23:59:00+01:00").getTime(),
  /** The general community applicants are invited into (InSpace Makers),
   * via the shortlink so the volatile group invite lives in one place. */
  communityUrl: "/shortlinks/makers",
} as const;

export const COURSE_STATUS = [
  "new",
  "chatted",
  "confirmed",
  "skipped",
] as const;

export type CourseStatus = (typeof COURSE_STATUS)[number];
