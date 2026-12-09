import type {
  ExpressionOrValue,
  FilterBuilder,
  NamedTableInfo,
} from "convex/server";
import { ConvexError, v } from "convex/values";
import {
  differenceInCalendarDays,
  differenceInHours,
  endOfDay,
  endOfMonth,
  format,
  isSameMonth,
  isWithinInterval,
  parseISO,
  startOfMonth,
  subWeeks,
} from "date-fns";
import { DateRangeImpl, DurationGroupImpl } from "../lib/date-range";
import { O, pipe } from "../lib/fp.helpers";
import { isReservable } from "../lib/plan-features";
import { calculateEndDate, formatDateToLocalISO } from "../lib/utils";
import type {
  AccessPlan,
  Booking,
  BookingWithDetails,
  TaggedBooking,
} from "../types";
import { api, internal } from "./_generated/api";
import type { DataModel, Doc, Id } from "./_generated/dataModel";
import {
  action,
  internalAction,
  type MutationCtx,
  mutation,
  query,
} from "./_generated/server";
import { requirePrivilege } from "./acl";
import { bookingDeletedAudit } from "./audits/entities";
import { DEFAULT_LIMIT } from "./constants";
import { dayKeyOf, lagosDay } from "./kpis";
import { readId } from "./myFunctions";
import { updateTodaysRegisterForSubscriber } from "./register_common";
import {
  assignSeats,
  getAvailableSeatsForDay,
  getUnassignedTicketsForDay,
} from "./seatOrchestrator";
import { BookImpl, paymentChannelValidator } from "./shared";

export const getBooking = query({
  args: {
    bookingId: v.id("bookings"),
  },
  handler: async (ctx, { bookingId }): Promise<BookingWithDetails> => {
    await requirePrivilege(ctx, "booking:read");

    return await ctx.runQuery(api.bookings.getDetails, { bookingId });
  },
});

/** @todo Vulnerability: should have some protection  */
export const systemGetBooking = query({
  args: {
    bookingId: v.id("bookings"),
  },
  handler: async (ctx, { bookingId }): Promise<Booking> => {
    return (await ctx.runQuery(api.bookings.getDetails, {
      bookingId,
    })) as Booking;
  },
});

export const getDetails = query({
  args: {
    bookingId: v.id("bookings"),
  },
  handler: async (ctx, { bookingId }) => {
    const booking = await ctx.db.get(bookingId);

    if (!booking) {
      throw new ConvexError("Booking not found");
    }

    const seats = await Promise.all(
      booking.seatIds.map((seatId) => ctx.db.get(seatId)),
    );

    const [user, creator, plan] = await Promise.all([
      ctx.db
        .query("profile")
        .filter((q) => q.eq(q.field("id"), booking.userId))
        .first(),
      booking.created_by === "system" || booking.created_by === undefined
        ? Promise.resolve("Booking system")
        : ctx.db
            .get(booking.created_by as Id<"users">)
            .then((e) => e?.name ?? "Anonymous")
            .catch(() => "--"),
      ctx.db
        .query("accessPlans")
        .filter((q) => q.eq(q.field("no_of_days"), booking.duration))
        .first(),
    ]);

    return {
      ...booking,
      creator,
      planName: plan?.name ?? `${booking.duration} days`,
      seats: seats.filter((seat) => seat !== null),
      user: user
        ? {
            id: user.id,
            name: `${user.firstName} ${user.lastName}`,
            email: user.email,
          }
        : {
            name: "Anonymous User",
            email: "--",
          },
    };
  },
});

export const createBooking = mutation({
  /**
   * Creates a new seat booking for the authenticated user.
   *
   * This mutation handles the complete booking process including:
   * - User authentication via Clerk
   * - Seat availability validation
   * - Pricing calculation based on duration
   * - Booking record creation
   *
   * @param args.userId - User ID (currently unused, user is determined from auth)
   * @param args.seatIds - Array of seat IDs to book
   * @param args.startDate - Booking start date in ISO string format (YYYY-MM-DD)
   * @param args.durationType - Duration type: "day" (1 day), "week" (6 days), or "month" (24 days)
   *
   * @returns Object containing:
   * - bookingIds: Array of created booking record IDs
   * - amount: Total booking amount in kobo (per seat)
   * - duration: Booking duration in days
   * - userInfo: User details (userId, userEmail, userName)
   * - message: Success message with payment instruction
   *
   * @throws Error if:
   * - User is not authenticated
   * - Duration type is not provided or invalid
   * - Start date is in the past
   * - Any requested seat is unavailable for the selected dates
   *
   * Pricing (per seat):
   * - Day: ₦1,500 (150,000 kobo)
   * - Week: ₦6,000 (600,000 kobo)
   * - Month: ₦24,000 (2,400,000 kobo)
   *
   * @example
   * ```typescript
   * const result = await createBooking({
   *   userId: "user123",
   *   seatIds: ["seat_123"],
   *   startDate: "2024-01-15",
   *   durationType: "week"
   * });
   * ```
   */
  args: {
    userId: v.string(),
    seatIds: v.array(v.id("seats")),
    startDate: v.string(),
    planKey: v.string(),
  },
  handler: async (ctx, args) => {
    // Get current user from Clerk
    const identity = await readId(ctx);
    if (!identity) throw new ConvexError("Must be logged in");

    const profile: Doc<"profile"> | null = await ctx.runQuery(
      api.myFunctions.getProfile,
    );

    if (!profile) throw new ConvexError("User profile not found");

    if (!profile.email) {
      throw new ConvexError(
        "User must have an email address before creating a booking",
      );
    }

    const userId: string = profile.id;
    const userEmail: string = profile.email;
    const userName: string = `${profile.firstName} ${profile.lastName}`;

    const accessPlan: AccessPlan | null = await ctx.runQuery(
      api.accessPlans.getByKey,
      {
        planKey: args.planKey,
      },
    );

    if (!accessPlan) {
      throw new ConvexError(`Access plan not found for type: ${args.planKey}`);
    }

    if (!isReservable(accessPlan.features)) {
      throw new ConvexError(
        `Plan "${accessPlan.name}" is not available for reservations`,
      );
    }

    const planDuration: number = accessPlan.no_of_days;
    const pricePerSeat: number = accessPlan.price * 100;

    if (pricePerSeat < 0) {
      throw new ConvexError("pricePerSeat must be non-negative");
    }
    const startDate = new Date(args.startDate);

    const startMs = startDate.getTime();
    const endDate: string = pipe(
      DateRangeImpl.deriveEndDate(planDuration, startDate),
      O.getOrThrowWith(
        () => new ConvexError("Error predicting `EndDate` from input"),
      ),
    );

    if (planDuration < 1) throw new ConvexError("Invalid date range");
    if (startMs < Date.now()) throw new ConvexError("Cannot book past dates");

    if (startDate.getDay() === 0) {
      throw new ConvexError(
        "Cannot book on Sundays. Please select another date.",
      );
    }

    if (args.seatIds.length === 0) throw new ConvexError("No seats selected");

    // Check availability for all requested seats
    for (const seatId of args.seatIds) {
      const conflictingBookedSeats = await ctx.db
        .query("bookedSeats")
        .withIndex("by_seat_and_status", (q) =>
          q.eq("seatId", seatId).eq("status", "confirmed"),
        )
        .collect();

      for (const bookedSeat of conflictingBookedSeats) {
        // get the associated booking to check date overlap
        const booking = await ctx.db.get(bookedSeat.bookingId);
        if (!booking) continue;

        const cmp = DateRangeImpl.compare({
          bookingRange: booking,
          requestedRange: { startDate, endDate },
        });

        const datesOverlap = !cmp.isContained();

        if (datesOverlap) {
          const seat = await ctx.db.get(seatId);
          throw new ConvexError(
            `Seat ${seat?.seatNumber} is not available for selected dates`,
          );
        }
      }
    }

    // Create booking records
    const now = Date.now();
    const amount = pricePerSeat * args.seatIds.length; // price per seat multiplied by number of seats

    const bookingId: Id<"bookings"> = await ctx.db.insert("bookings", {
      userId,
      seatIds: args.seatIds,
      duration: planDuration,
      startDate: args.startDate,
      endDate: endDate,
      durationType: DurationGroupImpl.resolveFromDays(planDuration),
      status: "pending",
      pricePerSeat,
      planKey: accessPlan.key,
      amount,
      created_by: "system",
      createdAt: now,
      updatedAt: now,
    });

    // Create bookedSeats entries for each seat
    for (const seatId of args.seatIds) {
      await ctx.db.insert("bookedSeats", {
        bookingId,
        seatId,
        status: "pending",
      });
    }

    return {
      bookingIds: [bookingId],
      amount,
      duration: planDuration,
      userInfo: { userId, userEmail, userName },
      message: "Bookings created. Please complete payment within 10 minutes.",
    };
  },
});

export const updateBooking = mutation({
  args: {
    bookingId: v.id("bookings"),
    startDate: v.string(),
    seatIds: v.array(v.id("seats")),
    planKey: v.string(),
  },
  handler: async (ctx, args) => {
    const identity = await readId(ctx);

    if (!identity) throw new ConvexError("Must be logged in");

    const userId = identity;

    const existingBooking = await ctx.db.get(args.bookingId);

    if (!existingBooking) {
      throw new ConvexError("Booking not found.");
    }

    if (existingBooking.userId !== userId) {
      throw new ConvexError("You are not authorized to update this booking.");
    }

    if (existingBooking.status !== "pending") {
      console.log("Booking Id: ", existingBooking._id);
      throw new ConvexError("Only pending bookings can be updated.");
    }

    if (!args.planKey) throw new ConvexError("Plan key is required");

    const accessPlan = await ctx.runQuery(api.accessPlans.getByKey, {
      planKey: args.planKey,
    });

    if (!accessPlan) {
      throw new ConvexError(`Access plan not found for key: ${args.planKey}`);
    }

    if (!isReservable(accessPlan.features)) {
      throw new ConvexError(
        `Plan "${accessPlan.name}" is not available for reservations`,
      );
    }

    const duration = accessPlan.no_of_days;
    const pricePerSeat = accessPlan.price * 100;
    const startDate = parseISO(args.startDate);
    if (Number.isNaN(startDate.getTime())) {
      throw new ConvexError("Invalid start date.");
    }
    const endDate = formatDateToLocalISO(calculateEndDate(startDate, duration));

    const amount = pricePerSeat * args.seatIds.length;

    await ctx.db.patch(args.bookingId, {
      startDate: args.startDate,
      endDate,
      seatIds: args.seatIds,
      durationType: DurationGroupImpl.resolveFromDays(duration),
      duration,
      pricePerSeat,
      amount,
    });

    return { success: true, bookingId: args.bookingId };
  },
});

// Get current user's bookings
export const getUserBookings = query({
  args: {
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const identity = await readId(ctx);
    if (!identity) throw new ConvexError("Must be logged in");

    const limit = args.limit ?? DEFAULT_LIMIT;
    const bookings = await ctx.db
      .query("bookings")
      .filter((q) => q.eq(q.field("userId"), identity))
      .take(limit);

    // Get seat details for each booking
    const bookingsWithSeats = await Promise.all(
      bookings.map(async (booking) => {
        // fetch all seats for this booking
        const seats = await Promise.all(
          booking.seatIds.map((seatId) => ctx.db.get(seatId)),
        );
        return {
          ...booking,
          seats: seats.filter((seat) => seat !== null), // filter out any null values
        };
      }),
    );

    return bookingsWithSeats;
  },
});

// Get current user's confirmed bookings
export const getUserConfirmedBookings = query({
  /**
   * Retrieves all confirmed bookings for the current user.
   *
   * @returns Array of confirmed bookings for the current user.
   */
  args: {
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const identity = await readId(ctx);

    if (!identity) {
      return [];
    }

    const userId = identity;
    const limit = args.limit ?? DEFAULT_LIMIT;

    const purchasedBookings = await ctx.db
      .query("bookings")
      .withIndex("by_startDate")
      .filter((q) => q.eq(q.field("userId"), userId))
      .filter((q) => q.eq(q.field("status"), "confirmed"))
      .take(limit);

    const purchasedBookingsWithSeats = await Promise.all(
      purchasedBookings.map(async (booking) => {
        const seats = await Promise.all(
          booking.seatIds.map((seatId) => ctx.db.get(seatId)),
        );
        return {
          ...booking,
          seats: seats.filter((seat) => seat !== null),
          role: "purchaser",
        };
      }),
    );

    const myTickets = await ctx.db
      .query("tickets")
      .withIndex("by_holder", (q) => q.eq("holderUserId", userId))
      .collect();

    const claimedBookingsWithSeats = await Promise.all(
      myTickets.map(async (ticket) => {
        const booking = await ctx.db.get(ticket.bookingId);

        // if booking doesn't exist or isn't confirmed
        if (booking?.status !== "confirmed") return null;

        // if user is the purchaser of this booking, it is already included
        // in list 1 above
        // Skip it here to avoid showing it twice.
        if (booking.userId === userId) return null;

        // fetch the specific seat for this ticket
        const seat =
          ticket.seatId !== "unassigned"
            ? await ctx.db.get(ticket.seatId)
            : null;

        // Return a structure matching the "purchased" one,
        // but 'seats' array only contains the ONE seat I claimed.
        return {
          ...booking,
          seats: seat ? [seat] : [],
          role: "guest",
        };
      }),
    );

    // filter out duplicates or invalid bookings
    const validClaimedBookings = claimedBookingsWithSeats.filter(
      (bookings) => bookings !== null,
    );

    const allBookings = [
      ...purchasedBookingsWithSeats,
      ...validClaimedBookings,
    ];

    return allBookings;
  },
});

export const myExpiringSubscription = query({
  /**
   * Returns the caller's active subscription expiring soonest, if any.
   * Active = confirmed booking covering today (Africa/Lagos).
   *
   * @returns `{ endDate, daysLeft }` or null when nothing is active.
   */
  args: {},
  handler: async (ctx) => {
    const identity = await readId(ctx);

    if (!identity) {
      return null;
    }

    const userId = identity;
    const today = dayKeyOf(lagosDay(Date.now()));
    const bookings = await ctx.db
      .query("bookings")
      .withIndex("user_id", (q) => q.eq("userId", userId))
      .filter((q) =>
        q.and(
          q.eq(q.field("status"), "confirmed"),
          // Subscriptions only: day passes have nothing to renew.
          q.or(
            q.eq(q.field("durationType"), "week"),
            q.eq(q.field("durationType"), "month"),
          ),
        ),
      )
      .collect();

    const active = bookings.filter(
      (booking) => booking.startDate <= today && today <= booking.endDate,
    );

    if (active.length === 0) {
      return null;
    }

    const soonest = active.sort((a, b) => (a.endDate < b.endDate ? -1 : 1))[0];
    const daysLeft = differenceInCalendarDays(
      parseISO(`${soonest.endDate}T00:00:00+01:00`),
      parseISO(`${today}T00:00:00+01:00`),
    );
    return {
      endDate: soonest.endDate,
      daysLeft,
      durationType: soonest.durationType,
    };
  },
});

// Horizon for the admin watch-list: both customer thresholds (5/2) fit
// inside it; an admin seeing tomorrow's warning is one-line tightening.
// ponytail: flat 7-day horizon, per-cadence split if admins complain.
const EXPIRING_SOON_WINDOW_DAYS = 7;

export const listExpiringSubscriptions = query({
  /**
   * Admin watch-list: confirmed week/month subscriptions active today
   * (Africa/Lagos) ending soonest, enriched with customer info.
   *
   * @returns Rows sorted by end date ascending, capped at 50.
   */
  args: {},
  handler: async (ctx) => {
    await requirePrivilege(ctx, "booking:read");

    const today = dayKeyOf(lagosDay(Date.now()));
    const bookings = await ctx.db
      .query("bookings")
      .filter((q) =>
        q.and(
          q.eq(q.field("status"), "confirmed"),
          q.or(
            q.eq(q.field("durationType"), "week"),
            q.eq(q.field("durationType"), "month"),
          ),
        ),
      )
      .collect();

    const active = bookings.filter(
      (booking) => booking.startDate <= today && today <= booking.endDate,
    );

    const rows = await Promise.all(
      active.map(async (booking) => {
        const daysLeft = differenceInCalendarDays(
          parseISO(`${booking.endDate}T00:00:00+01:00`),
          parseISO(`${today}T00:00:00+01:00`),
        );
        const user = await ctx.db
          .query("profile")
          .withIndex("by_user_id", (q) => q.eq("id", booking.userId))
          .first();
        return {
          bookingId: booking._id,
          endDate: booking.endDate,
          daysLeft,
          durationType: booking.durationType,
          user: {
            id: booking.userId,
            name: user
              ? `${user.firstName} ${user.lastName}`
              : "Anonymous User",
            email: user?.email ?? null,
          },
        };
      }),
    );
    return rows
      .filter((row) => row.daysLeft <= EXPIRING_SOON_WINDOW_DAYS)
      .sort((a, b) => (a.endDate < b.endDate ? -1 : 1))
      .slice(0, 50);
  },
});

export const getUserPendingBookings = query({
  /**
   * Retrieves all pending bookings for the current user.
   *
   * @returns Array of pending bookings for the current user.
   */
  args: {
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const identity = await readId(ctx);

    if (!identity) {
      return [];
    }

    const limit = args.limit ?? DEFAULT_LIMIT;
    const bookings = await ctx.db
      .query("bookings")
      .withIndex("by_startDate")
      .order("asc")
      .filter((q) => q.eq(q.field("userId"), identity))
      .filter((q) => q.eq(q.field("status"), "pending"))
      .take(limit);

    // Get seat details for each booking
    const bookingsWithSeats = await Promise.all(
      bookings.map(async (booking) => {
        // fetch all seats for this booking
        const seats = await Promise.all(
          booking.seatIds.map((seatId) => ctx.db.get(seatId)),
        );
        return {
          ...booking,
          seats: seats.filter((seat) => seat !== null),
        };
      }),
    );

    return bookingsWithSeats;
  },
});

export const systemActionConfirmBooking = mutation({
  /**
   * Confirms a booking and updates bookedSeats status.
   *
   * This mutation:
   * - Updates the booking status to "confirmed"
   * - Updates all associated bookedSeats records to "confirmed"
   *
   * @param bookingId ID of the booking to confirm
   * @returns Object containing:
   * - bookingId: ID of the confirmed booking
   */
  args: {
    bookingId: v.id("bookings"),
  },
  handler: async (ctx, args) => {
    const booking = (await ctx.db.get(args.bookingId)) as Booking | null;
    if (!booking) throw new ConvexError("Booking not found");

    // Verify all seats exist
    const seats = await Promise.all(
      booking.seatIds.map((seatId) => ctx.db.get(seatId)),
    );

    if (seats.some((seat) => seat === null)) {
      throw new ConvexError("One or more seats not found");
    }

    // update booking status
    await ctx.db.patch(args.bookingId, {
      status: "confirmed",
    });

    // update all bookedSeats records to confirmed
    const bookedSeats = await ctx.db
      .query("bookedSeats")
      .filter((q) => q.eq(q.field("bookingId"), args.bookingId))
      .collect();

    for (const bookedSeat of bookedSeats) {
      await ctx.db.patch(bookedSeat._id, {
        status: "confirmed",
      });
    }

    const { ownerTicketId } = await ctx.runMutation(
      api.bookings.generateTickets,
      {
        bookingId: args.bookingId,
      },
    );

    await updateTodaysRegisterForSubscriber(ctx, {
      actorId: "system",
      userId: booking.userId,
      ticketId: ownerTicketId,
      booking,
    });

    return {
      bookingId: args.bookingId,
    };
  },
});

// Mark seat as available when booking has expired
export const markExpiredSeatsAvailable = mutation({
  /**
   *
   * This mutation:
   * - Finds all confirmed bookings that have passed their end date
   * - Updates their status to "used-up"
   *
   * Is called periodically to automatically handle completed bookings.
   *
   * @returns Object containing:
   * - expiredBookingIds: Array of booking IDs that were marked as used-up
   */
  handler: async (ctx) => {
    const today = formatDateToLocalISO(new Date());

    // Find all confirmed bookings that have completed
    const expiredBookings = await ctx.db
      .query("bookings")
      .filter((q) =>
        q.and(
          q.eq(q.field("status"), "confirmed"),
          q.lt(q.field("endDate"), today),
        ),
      )
      .collect();

    const expiredBookingIds = [];
    let availableSeats = 0;

    // Update each expired booking and mark seat as available
    for (const booking of expiredBookings) {
      // Update booking status to expired
      await ctx.db.patch(booking._id, {
        status: "used-up",
        updatedAt: Date.now(),
      });

      expiredBookingIds.push(booking._id);
      availableSeats++;
    }

    return {
      expiredBookingIds,
      availableSeats,
    };
  },
});

export const cancelBooking = mutation({
  args: {
    bookingId: v.id("bookings"),
  },
  handler: async (ctx, { bookingId }) => {
    const caller = await readId(ctx);
    if (!caller) throw new ConvexError("Authentication required.");

    const booking = await ctx.db.get(bookingId);
    if (!booking) {
      throw new ConvexError("Booking not found");
    }

    if (!["pending", "confirmed"].includes(booking.status)) {
      throw new ConvexError(
        `Cannot cancel booking with status: ${booking.status}`,
      );
    }

    if (booking.userId !== caller) {
      await requirePrivilege(ctx, "booking:update");
    }

    await ctx.db.patch(bookingId, {
      status: "cancelled",
      updatedAt: Date.now(),
    });

    const bookedSeats = await ctx.db
      .query("bookedSeats")
      .filter((q) => q.eq(q.field("bookingId"), booking._id))
      .collect();

    // mark associated bookedSeats as expired
    for (const bookedSeat of bookedSeats) {
      await ctx.db.patch(bookedSeat._id, {
        status: "cancelled",
      });
    }

    return { success: true, bookingId };
  },
});

export const deleteBooking = mutation({
  args: {
    bookingId: v.id("bookings"),
  },
  handler: async (ctx, { bookingId }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new ConvexError("Authentication required.");

    await requirePrivilege(ctx, "booking:delete");

    const booking = await ctx.db.get(bookingId);
    if (!booking) {
      throw new ConvexError("Booking not found");
    }

    const ageInHours = differenceInHours(
      new Date(),
      new Date(booking.createdAt),
    );
    if (ageInHours > 48) {
      throw new ConvexError(
        "Cannot delete bookings older than 48 hours. Contact support if needed.",
      );
    }

    const ticketIds: string[] = [];
    const tickets = await ctx.db
      .query("tickets")
      .withIndex("by_booking", (q) => q.eq("bookingId", bookingId))
      .collect();

    for (const ticket of tickets) {
      ticketIds.push(ticket._id);
      const registerEntries = await ctx.db
        .query("daily_register")
        .withIndex("by_ticket", (q) => q.eq("ticketId", ticket._id))
        .collect();

      for (const entry of registerEntries) {
        await ctx.db.patch(entry._id, { ticketId: undefined });
      }

      await ctx.db.delete(ticket._id);
    }

    const bookedSeats = await ctx.db
      .query("bookedSeats")
      .filter((q) => q.eq(q.field("bookingId"), bookingId))
      .collect();

    for (const bookedSeat of bookedSeats) {
      await ctx.db.delete(bookedSeat._id);
    }

    for (const seatId of booking.seatIds) {
      await ctx.db.patch(seatId, { isBooked: false });
    }

    await ctx.db.delete(bookingId);

    await ctx.scheduler.runAfter(
      0,
      internal.audit.log,
      bookingDeletedAudit({
        actorId: String(identity.profile_id),
        targetId: bookingId,
        ownerUserId: booking.userId,
        seatIds: booking.seatIds,
        amount: booking.amount,
        duration: booking.duration,
        durationType: DurationGroupImpl.resolveFromDays(booking.duration),
        planKey: booking.planKey,
        status: booking.status,
        ticketCount: ticketIds.length,
      }),
    );

    return { success: true };
  },
});

// Both cron janitors below used to full-scan the bookings table and then
// full-scan bookedSeats for every booking, which blew past the mutation op
// limit ("timed out performing too many system operations"). They now walk
// the by_status index in bounded batches and reschedule themselves until the
// backlog is drained.
const JANITOR_BATCH = 100;

type BookingsInfo = NamedTableInfo<DataModel, "bookings">;

type JanitorSpec = {
  status: "pending" | "confirmed";
  due: (q: FilterBuilder<BookingsInfo>) => ExpressionOrValue<boolean>;
  seatStatus: "expired" | "used-up";
  now: number;
};

const expireBookings = async (ctx: MutationCtx, spec: JanitorSpec) => {
  const expired: Id<"bookings">[] = [];

  const candidates = await ctx.db
    .query("bookings")
    .withIndex("by_status", (q) => q.eq("status", spec.status))
    .filter(spec.due)
    .take(JANITOR_BATCH);

  for (const booking of candidates) {
    await ctx.db.patch(booking._id, {
      status: spec.seatStatus === "expired" ? "expired" : "used-up",
      updatedAt: spec.now,
    });
    expired.push(booking._id);

    const seats = await ctx.db
      .query("bookedSeats")
      .withIndex("by_booking", (q) => q.eq("bookingId", booking._id))
      .collect();

    for (const seat of seats) {
      await ctx.db.patch(seat._id, { status: spec.seatStatus });
    }
  }

  return { expired, scanned: candidates.length };
};

export const markExpiredPendingBookings = mutation({
  /**
   * Marks pending bookings as expired if they've been pending too long.
   * Called periodically by a cron job.
   */
  handler: async (ctx) => {
    const now = Date.now();
    const expirationTime = 10 * 60 * 1000; // 10 minutes in milliseconds
    const cutoffTime = now - expirationTime;

    const { expired: expiredBookingIds, scanned } = await expireBookings(ctx, {
      status: "pending",
      due: (q) => q.lt(q.field("createdAt"), cutoffTime),
      seatStatus: "expired",
      now,
    });

    if (scanned === JANITOR_BATCH) {
      await ctx.scheduler.runAfter(
        0,
        api.bookings.markExpiredPendingBookings,
        {},
      );
    }

    return {
      expiredBookingIds,
      processedAt: now,
    };
  },
});

export const markCompletedBookingsAsUsedUp = mutation({
  handler: async (ctx) => {
    const now = Date.now();
    const nowISO = formatDateToLocalISO(new Date(now));

    const { expired: usedUpBookings, scanned } = await expireBookings(ctx, {
      status: "confirmed",
      due: (q) => q.lt(q.field("endDate"), nowISO),
      seatStatus: "used-up",
      now,
    });

    if (scanned === JANITOR_BATCH) {
      await ctx.scheduler.runAfter(
        0,
        api.bookings.markCompletedBookingsAsUsedUp,
        {},
      );
    }

    return {
      usedUpBookings,
      processedAt: now,
    };
  },
});

export const markBookingAsExpired = mutation({
  args: {
    bookingId: v.id("bookings"),
  },
  handler: async (ctx, { bookingId }) => {
    await requirePrivilege(ctx, "booking:update");

    const booking = await ctx.db.get(bookingId);
    if (!booking) {
      throw new ConvexError("Booking not found");
    }

    await ctx.db.patch(bookingId, {
      status: "expired",
      updatedAt: Date.now(),
    });

    const bookedSeats = await ctx.db
      .query("bookedSeats")
      .filter((q) => q.eq(q.field("bookingId"), bookingId))
      .collect();

    // mark associated bookedSeats as expired
    for (const bookedSeat of bookedSeats) {
      await ctx.db.patch(bookedSeat._id, {
        status: "expired",
      });
    }

    return {
      success: true,
      booking,
    };
  },
});

export const getFullyBookedDates = query({
  handler: async (ctx) => {
    // Get total number of seats
    const allSeats = await ctx.db.query("seats").collect();
    const totalSeats = allSeats.length;

    // Get all confirmed bookedSeats
    const confirmedBookedSeats = await ctx.db
      .query("bookedSeats")
      .withIndex("by_status", (q) => q.eq("status", "confirmed"))
      .collect();

    // Group by date
    const dateSeatsMap = new Map<string, Set<string>>();

    for (const bookedSeat of confirmedBookedSeats) {
      // Get the booking to check date range
      const booking = await ctx.db.get(bookedSeat.bookingId);
      if (!booking) continue;

      const startDate = new Date(booking.startDate);
      const endDate = new Date(booking.endDate);

      // Normalize to midnight
      startDate.setHours(0, 0, 0, 0);
      endDate.setHours(0, 0, 0, 0);

      const currentDate = new Date(startDate);

      while (currentDate <= endDate) {
        const dateKey = formatDateToLocalISO(currentDate);

        if (!dateSeatsMap.has(dateKey)) {
          dateSeatsMap.set(dateKey, new Set());
        }

        if (bookedSeat.seatId !== "unassigned") {
          dateSeatsMap.get(dateKey)?.add(bookedSeat.seatId);
        }
        currentDate.setDate(currentDate.getDate() + 1);
      }
    }

    // Find fully booked dates
    const fullyBookedDates: string[] = [];
    dateSeatsMap.forEach((seats, date) => {
      if (seats.size === totalSeats) {
        fullyBookedDates.push(date);
      }
    });

    return fullyBookedDates;
  },
});

export const generateTickets = mutation({
  args: { bookingId: v.id("bookings") },
  handler: async (ctx, args) => {
    const booking = await ctx.db.get(args.bookingId);

    if (booking?.status !== "confirmed") {
      throw new ConvexError("Booking not found or not confirmed");
    }

    // check if tickets already exist to prevent duplicates
    const existingTickets = await ctx.db
      .query("tickets")
      .withIndex("by_booking", (q) => q.eq("bookingId", args.bookingId))
      .collect();

    if (existingTickets.length > 0) {
      const owner =
        existingTickets.find((t) => t.holderUserId === booking.userId) ??
        existingTickets[0];
      return {
        ownerTicketId: owner._id,
        guestTicketIds: existingTickets
          .filter((t) => t._id !== owner._id)
          .map((t) => t._id),
      };
    }

    const ticketIds: Id<"tickets">[] = [];

    // create a ticket and set the seat as unassigned
    if (booking.seatIds.length === 0) {
      const id = await ctx.db.insert("tickets", {
        bookingId: booking._id,
        seatId: "unassigned",
        holderUserId: booking.userId,
        status: "claimed",
        claimedAt: Date.now(),
      });

      return { ownerTicketId: id, guestTicketIds: [] };
    }

    // create a ticket for each seat
    for (let i = 0; i < booking.seatIds.length; i++) {
      const seat = booking.seatIds[i];

      // automatically assign the FIRST seat to the purchaser
      const isFirstSeat = i === 0;

      const id = await ctx.db.insert("tickets", {
        bookingId: booking._id,
        seatId: seat,
        holderUserId: isFirstSeat ? booking.userId : undefined,
        status: isFirstSeat ? "claimed" : "reserved",
        claimedAt: isFirstSeat ? Date.now() : undefined,
      });

      ticketIds.push(id);
    }

    return { ownerTicketId: ticketIds[0], guestTicketIds: ticketIds.slice(1) };
  },
});

export const getBookingWithTickets = query({
  args: { bookingId: v.id("bookings") },
  handler: async (ctx, args) => {
    await requirePrivilege(ctx, "booking:read");

    const booking = await ctx.db.get(args.bookingId);
    if (!booking) return null;

    const tickets = await ctx.db
      .query("tickets")
      .withIndex("by_booking", (q) => q.eq("bookingId", args.bookingId))
      .collect();

    const ticketsWithSeatData = await Promise.all(
      tickets.map(async (ticket) => {
        const seat =
          ticket.seatId !== "unassigned"
            ? await ctx.db.get(ticket.seatId)
            : null;

        return {
          ...ticket,
          seatNumber: seat?.seatNumber,
        };
      }),
    );

    return {
      ...booking,
      tickets: ticketsWithSeatData,
    };
  },
});

export const claimTicket = mutation({
  args: { ticketId: v.id("tickets") },
  handler: async (ctx, args) => {
    const profileId = await readId(ctx);

    if (!profileId) {
      throw new ConvexError("Unauthorized");
    }

    const ticket = await ctx.db.get(args.ticketId);
    if (!ticket) throw new ConvexError("Ticket not found");
    if (ticket.holderUserId) throw new ConvexError("Seat already claimed");

    // prevent a user from claiming multiple seats in the same booking
    const alreadyClaimed = await ctx.db
      .query("tickets")
      .withIndex("by_booking_and_holder", (q) =>
        q.eq("bookingId", ticket.bookingId).eq("holderUserId", profileId),
      )
      .first();

    if (alreadyClaimed)
      throw new ConvexError("You have already claimed a seat in this booking.");

    await ctx.db.patch(args.ticketId, {
      holderUserId: profileId,
      status: "claimed",
      claimedAt: Date.now(),
    });

    const booking = (await ctx.db.get(ticket.bookingId)) as Booking | null;

    if (booking) {
      await updateTodaysRegisterForSubscriber(ctx, {
        actorId: profileId,
        userId: profileId,
        ticketId: args.ticketId,
        booking,
      });
    }
  },
});

export const getAllBookings = query({
  args: {
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    // Add admin check here
    await requirePrivilege(ctx, "attendance:read");

    const limit = args.limit ?? DEFAULT_LIMIT;
    const bookings = await ctx.db.query("bookings").take(limit);

    // Get seat and user details for each booking
    const bookingsWithDetails = await Promise.all(
      bookings.map(async (booking) => {
        // fetch all seats for this booking
        const seats = await Promise.all(
          booking.seatIds.map((seatId) => ctx.db.get(seatId)),
        );
        const user = await ctx.db
          .query("profile")
          .filter((q) => q.eq(q.field("id"), booking.userId))
          .first();

        return {
          ...booking,
          seats: seats.filter((seat) => seat !== null), // filter out any null values
          user: user
            ? {
                id: user.id,
                name: `${user.firstName} ${user.lastName}`,
                email: user.email,
              }
            : {
                name: "Anonymous User",
                email: "--",
              },
        };
      }),
    );

    return bookingsWithDetails;
  },
});

export const removeClaim = mutation({
  args: { ticketId: v.id("tickets") },
  handler: async (ctx, args) => {
    const profileId = await readId(ctx);

    if (!profileId) throw new ConvexError("Unauthorized");

    const ticket = await ctx.db.get(args.ticketId);
    if (!ticket) throw new ConvexError("Ticket not found");

    if (!ticket.holderUserId) {
      console.info("No action taken, ticket is unclaimed");
      return;
    }

    await ctx.db.patch(args.ticketId, {
      holderUserId: undefined,
      claimedAt: undefined,
      status: "reserved",
    });
  },
});

export const createManualBooking = mutation({
  args: {
    userId: v.string(),
    planKey: v.string(),
    startDate: v.string(),
    seatId: v.optional(v.id("seats")),
    // Forced choice: the desk must say how the money arrived. No default,
    // because a guessed channel corrupts per-channel reconciliation.
    channel: paymentChannelValidator,
  },
  handler: async (ctx, args) => {
    const profileId = await readId(ctx);

    if (!profileId) throw new ConvexError("Unauthorized");

    await requirePrivilege(ctx, "booking:create");

    const { userId, planKey, startDate, seatId, channel } = args;

    const profile = await ctx.db
      .query("profile")
      .withIndex("by_user_id", (q) => q.eq("id", userId))
      .first();

    if (!profile) throw new ConvexError("Customer not found");

    const plan = (await ctx.runQuery(api.accessPlans.getByKey, {
      planKey,
    })) as AccessPlan | null;

    if (plan == null) {
      throw new ConvexError("Invalid plan");
    }

    const durationType = DurationGroupImpl.resolveFromDays(plan.no_of_days);
    const now = new Date();
    const bookingStartDate = parseISO(startDate);
    const bookingEndDate = calculateEndDate(bookingStartDate, plan.no_of_days);

    const last2Weeks = subWeeks(now, 2);

    if (bookingStartDate < last2Weeks) {
      throw new ConvexError("Start date cannot be later than 2 weeks ago");
    }

    if (bookingEndDate <= bookingStartDate) {
      throw new ConvexError("End date must be after start date.");
    }

    const newStart = format(bookingStartDate, "yyyy-MM-dd");
    const newEnd = format(bookingEndDate, "yyyy-MM-dd");

    const existingBookings = await ctx.db
      .query("bookings")
      .withIndex("user_id", (q) => q.eq("userId", userId))
      .filter((q) => q.eq(q.field("status"), "confirmed"))
      .collect();

    for (const existing of existingBookings) {
      const overlaps =
        newStart <= existing.endDate && newEnd >= existing.startDate;
      if (overlaps) {
        throw new ConvexError("Date range overlaps with an existing booking.");
      }
    }

    const seatIds: Id<"seats">[] = [];

    if (seatId == null) {
      throw new ConvexError("Please select a Seat");
    }

    const seat = await ctx.db.get(seatId);

    if (!seat) {
      throw new ConvexError("Seat not found");
    }

    const conflictingBookedSeats = await ctx.db
      .query("bookedSeats")
      .withIndex("by_seat_and_status", (q) =>
        q.eq("seatId", seatId).eq("status", "confirmed"),
      )
      .collect();

    for (const bookedSeat of conflictingBookedSeats) {
      const booking = await ctx.db.get(bookedSeat.bookingId);
      if (!booking) continue;

      const datesOverlap = !(
        booking.endDate < newStart || booking.startDate > newEnd
      );
      if (datesOverlap) {
        throw new ConvexError(
          `Seat ${seat.seatNumber} is not available for selected dates`,
        );
      }
    }

    seatIds.push(seatId);

    const number_of_seats = 1;
    const amount_paid = plan.price * 100;
    const pricePerSeat = amount_paid / number_of_seats;
    if (pricePerSeat < 0) {
      throw new ConvexError("pricePerSeat must be non-negative");
    }

    const bookingId = (await ctx.db.insert("bookings", {
      userId,
      seatIds,
      duration: plan.no_of_days,
      startDate: format(bookingStartDate, "yyyy-MM-dd"),
      endDate: format(bookingEndDate, "yyyy-MM-dd"),
      durationType,
      pricePerSeat,
      amount: amount_paid,
      status: "confirmed",
      channel,
      created_by: profileId,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    })) as unknown as Id<"bookings">;

    await ctx.db.insert("bookedSeats", {
      bookingId,
      seatId,
      status: "confirmed",
    });

    const { ownerTicketId } = await ctx.runMutation(
      api.bookings.generateTickets,
      {
        bookingId,
      },
    );

    const createdBooking = (await ctx.db.get(bookingId)) as Booking | null;

    if (createdBooking) {
      await updateTodaysRegisterForSubscriber(ctx, {
        actorId: profileId,
        userId,
        ticketId: ownerTicketId,
        booking: createdBooking,
      });
    }

    return bookingId;
  },
});

function parseMonthArg(value: string, argName = "month"): string {
  if (!/^\d{4}-\d{2}$/.test(value)) {
    throw new ConvexError(
      `Invalid ${argName}: "${value}". Expected format: yyyy-MM (e.g. "2025-04").`,
    );
  }

  const [year, month] = value.split("-").map(Number);

  if (month < 1 || month > 12) {
    throw new ConvexError(
      `Invalid ${argName}: "${value}". Month must be between 01 and 12.`,
    );
  }

  if (year < 2000 || year > 2100) {
    throw new ConvexError(
      `Invalid ${argName}: "${value}". Year must be between 2000 and 2100.`,
    );
  }

  return value;
}

export const list = query({
  args: {
    month: v.string(),
    planKey: v.optional(v.string()),
    overflow: v.optional(v.boolean()),
    channel: v.optional(
      v.union(paymentChannelValidator, v.literal("unrecorded")),
    ),
  },
  handler: async (ctx, args) => {
    const { planKey } = args;
    await requirePrivilege(ctx, "reports:read");
    const validatedMonth = parseMonthArg(args.month, "month");
    const targetDate = parseISO(`${validatedMonth}-01`);
    const monthStart = startOfMonth(targetDate);
    const monthEnd = endOfMonth(targetDate);

    const monthStartStr = format(monthStart, "yyyy-MM-dd");
    const monthEndStr = format(monthEnd, "yyyy-MM-dd");

    let filterDuration: number | null = null;
    if (planKey && planKey !== "all") {
      const plan = await ctx.db
        .query("accessPlans")
        .withIndex("plan_key", (q) => q.eq("key", planKey))
        .first();
      if (plan) filterDuration = plan.no_of_days;
    }

    const bookings = await ctx.db
      .query("bookings")
      .withIndex("by_startDate", (q) =>
        q.gte("startDate", monthStartStr).lte("startDate", monthEndStr),
      )
      .collect();

    const filtered = bookings.filter((booking) => {
      if (booking.status !== "confirmed" && booking.status !== "used-up")
        return false;

      if (filterDuration !== null && booking.duration !== filterDuration)
        return false;

      if (args.channel === "unrecorded") {
        if (booking.channel !== undefined) return false;
      } else if (
        args.channel !== undefined &&
        booking.channel !== args.channel
      ) {
        return false;
      }

      const startInMonth = isSameMonth(parseISO(booking.startDate), targetDate);
      const endInMonth = isSameMonth(parseISO(booking.endDate), targetDate);

      if (args.overflow) {
        return startInMonth && !endInMonth;
      }

      return startInMonth;
    });

    const bookingsWithCustomer = await Promise.all(
      filtered.map(async (booking) => {
        const [user, plan] = await Promise.all([
          ctx.db
            .query("profile")
            .filter((q) => q.eq(q.field("id"), booking.userId))
            .first(),
          ctx.db
            .query("accessPlans")
            .filter((q) => q.eq(q.field("no_of_days"), booking.duration))
            .first(),
        ]);

        return {
          ...booking,
          planName: plan?.name ?? `${booking.duration} days`,
          user: user
            ? {
                id: user.id,
                name: `${user.firstName} ${user.lastName}`,
                email: user.email,
              }
            : {
                id: booking.userId,
                name: "Anonymous User",
                email: null,
              },
        };
      }),
    );

    return {
      overflow: args.overflow ?? false,
      bookings: bookingsWithCustomer,
    };
  },
});

export const exportList = action({
  args: {
    month: v.string(),
    planKey: v.optional(v.string()),
    overflow: v.optional(v.boolean()),
    channel: v.optional(
      v.union(paymentChannelValidator, v.literal("unrecorded")),
    ),
  },
  handler: async (ctx, args) => {
    const { valid } = await ctx.runQuery(api.acl.hasPrivilege, {
      privilege: "reports:read",
    });

    if (!valid) {
      throw new ConvexError(
        'Access denied. Required privilege: "reports:read".',
      );
    }

    const bookings = await ctx.runQuery(api.bookings.list, {
      month: args.month,
      planKey: args.planKey,
      overflow: args.overflow,
      channel: args.channel,
    });

    const headers = [
      "Customer Name",
      "Email",
      "Duration Type",
      "Amount",
      "Payment Channel",
      "Created Date",
    ];
    const rows = bookings.bookings.map((b) => [
      `"${b.user.name}"`,
      b.user.email ? `"${b.user.email}"` : "",
      b.durationType,
      (b.amount / 100).toString(),
      b.channel ?? "unrecorded",
      new Date(b.createdAt).toISOString().split("T")[0],
    ]);

    const csv = [headers.join(","), ...rows.map((row) => row.join(","))].join(
      "\n",
    );
    const blob = new Blob([csv], { type: "text/csv" });

    const storageId = await ctx.storage.store(blob);

    const twelveHoursMs = 12 * 60 * 60 * 1000;
    await ctx.scheduler.runAfter(
      twelveHoursMs,
      internal.bookings.deleteExport,
      { storageId },
    );

    return { storageUrl: await ctx.storage.getUrl(storageId) };
  },
});

export const assignUnassignedSeats = mutation({
  args: { day: v.string() },
  handler: async (ctx, { day }) => {
    const [available, unassigned] = await Promise.all([
      getAvailableSeatsForDay(ctx, day),
      getUnassignedTicketsForDay(ctx, day),
    ]);

    const result = assignSeats(available, unassigned);

    for (const a of result.assignments) {
      await ctx.db.patch(a.ticketId, { seatId: a.seatId });

      await ctx.db.insert("bookedSeats", {
        bookingId: a.bookingId,
        seatId: a.seatId,
        status: "confirmed",
      });

      const booking = await ctx.db.get(a.bookingId);
      if (booking) {
        await ctx.db.patch(a.bookingId, {
          seatIds: [...booking.seatIds, a.seatId],
        });
      }
    }

    return result;
  },
});

export const deleteExport = internalAction({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, args) => {
    await ctx.storage.delete(args.storageId);
  },
});

export const getUserActiveBookings = query({
  args: { userId: v.string() },
  handler: async (ctx, args): Promise<TaggedBooking | null> => {
    const bookings = (await ctx.db
      .query("bookings")
      .withIndex("user_id", (q) => q.eq("userId", args.userId))
      .filter((q) => q.eq(q.field("status"), "confirmed"))
      .collect()) as Booking[];

    for (const booking of bookings) {
      if (
        isWithinInterval(new Date(), {
          start: parseISO(booking.startDate),
          end: endOfDay(parseISO(booking.endDate)),
        })
      ) {
        return BookImpl.normalize(booking);
      }
    }

    return null;
  },
});
