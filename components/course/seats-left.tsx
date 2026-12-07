"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { COURSE } from "@/lib/course-signups";

type Mode = "physical" | "virtual";

type SeatsLeftProps = { mode: Mode };

const CAPACITY: Record<Mode, number> = {
  physical: COURSE.physicalSeats,
  virtual: COURSE.virtualSeats,
};

// Evaluated once per page load; the server rejects late applications anyway.
const APPLICATIONS_CLOSED = Date.now() > COURSE.applyDeadline;

/** Seats still open per mode, or undefined while loading. */
export function useSeatsLeft():
  | { physical: number; virtual: number }
  | undefined {
  const taken = useQuery(api.events.seatCounts, {});
  if (taken === undefined) return undefined;

  const left = (mode: Mode) => Math.max(0, CAPACITY[mode] - taken[mode]);
  return { physical: left("physical"), virtual: left("virtual") };
}

/** "1 slot" / "17 slots", shared by the seat copy. */
export function slotCount(n: number): string {
  return `${n} slot${n === 1 ? "" : "s"}`;
}

/** Short text for a seat card, e.g. "17 slots left". */
export function SeatsLeft({ mode }: SeatsLeftProps) {
  const left = useSeatsLeft();
  if (left === undefined) return <>{slotCount(CAPACITY[mode])}</>;

  return <>{left[mode] === 0 ? "Full" : `${slotCount(left[mode])} left`}</>;
}

/** Hero line: "7 in-person · 84 online slots left", hidden once closed. */
export function SeatsLeftNote() {
  const left = useSeatsLeft();
  if (left === undefined || APPLICATIONS_CLOSED) return null;
  return (
    <p className="text-sm font-medium">
      {slotCount(left.physical)} in-person · {slotCount(left.virtual)} online
      left
    </p>
  );
}
