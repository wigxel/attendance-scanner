"use client";

import { useQuery } from "convex/react";
import { useEffect, useState } from "react";
import { api } from "@/convex/_generated/api";
import { COURSE } from "@/lib/course-signups";

type Mode = "physical" | "virtual";

type SeatsLeftProps = { mode: Mode };

const CAPACITY: Record<Mode, number> = {
  physical: COURSE.physicalSeats,
  virtual: COURSE.virtualSeats,
};

// Evaluated after mount only: at build time (prerender) Date.now() differs
// from the client's clock, so a module-level check breaks hydration once the
// deadline passes — the server HTML shows the note, the client unmounts it.
/** True once the application deadline has passed, false until mounted
 * (hydration-safe: prerendered HTML always matches the first client render). */
export function useApplicationsClosed(): boolean {
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    const evaluate = () => setClosed(Date.now() > COURSE.applyDeadline);
    evaluate();
  }, []);

  return closed;
}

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

/** Hero line: big seat counts, hidden once applications close. */
export function SeatsLeftNote() {
  const left = useSeatsLeft();
  const countdown = useCountdown();
  const closed = useApplicationsClosed();

  if (left === undefined || closed) return null;

  return (
    <div className="flex flex-col gap-3 py-0 md:gap-4 md:py-8">
      {/* div, not p: block-level children inside p get auto-closed by the
          browser's parser, which desyncs the DOM and fails hydration */}
      <div className="flex gap-4">
        <div className="flex flex-col gap-1">
          <span className="font-heading text-4xl font-black tracking-tight">
            {left.physical}
          </span>

          <span className="text-sm font-medium">in-person seats left</span>
        </div>

        <div className="flex flex-col gap-1">
          <span className="font-heading text-4xl font-black tracking-tight">
            {left.virtual}
          </span>
          <span className="text-sm font-medium">online seats left</span>
        </div>
      </div>

      <p className="text-muted-foreground flex flex-wrap gap-x-2 text-sm">
        <span>Applications close 15 December, 2026 —</span>
        {countdown ? <Countdown value={countdown} /> : null}
      </p>
    </div>
  );
}

const pad2 = (n: number) => String(n).padStart(2, "0");

/** "3d 04:12:36", or null before mount / after the deadline. */
function useCountdown(): string | null {
  const [remaining, setRemaining] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => setRemaining(COURSE.applyDeadline - Date.now());
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);

  if (remaining === null || remaining <= 0) return null;

  const seconds = Math.floor(remaining / 1000);
  return `${Math.floor(seconds / 86400)}d ${pad2(Math.floor((seconds % 86400) / 3600))}:${pad2(Math.floor((seconds % 3600) / 60))}:${pad2(seconds % 60)}`;
}

type CountdownProps = { value: string };

function Countdown({ value }: CountdownProps) {
  return (
    <span className="font-heading font-black text-primary no-underline">
      {value} left
    </span>
  );
}
