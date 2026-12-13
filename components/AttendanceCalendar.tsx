"use client";
import { useQuery } from "convex/react";
import {
  addDays,
  addMonths,
  endOfDay,
  format,
  parseISO,
  startOfDay,
} from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { motion as m } from "motion/react";
import { createContext, useContext, useState } from "react";
import { createStore, useStore } from "zustand";
import { Button } from "@/components/ui/button";
import { api } from "@/convex/_generated/api";
import { useProfile } from "@/hooks/auth";
import { DateCalendar } from "./DateCalendar";

interface StoreState {
  month: Date;
  setMonth: (month: Date) => void;
}

const createMonthStore = () =>
  createStore<StoreState>((setter) => ({
    month: new Date(),
    setMonth: (month: Date) => {
      setter({ month });
    },
  }));

// One store per user, not one per module. A module-level store is shared by
// every SSR request on the server, so one member's month navigation leaks
// into the next member's server HTML — and the server's stale month vs the
// client's current month hydration-fails as React error #418 (args[]=HTML).
const MonthStoreContext = createContext<ReturnType<
  typeof createMonthStore
> | null>(null);

function useMonthStore() {
  const store = useContext(MonthStoreContext);
  if (!store) {
    throw new Error("useMonthStore requires an <AttendanceCalendar> ancestor");
  }
  return useStore(store);
}

export function AttendanceCalendar() {
  const [store] = useState(createMonthStore);
  const { setMonth, month } = useStore(store);

  // Fetch attendance data for the selected month
  const attendanceDays = useAttendanceList(month);
  const parsed_dates = attendanceDays.map((record) =>
    parseISO(record.timestamp),
  );

  return (
    <MonthStoreContext.Provider value={store}>
      <section className="space-y-4">
        <DateCalendar days={parsed_dates} month={month} setMonth={setMonth} />
      </section>
    </MonthStoreContext.Provider>
  );
}

function useAttendanceList(month: Date) {
  const { data: profile } = useProfile();

  return (
    useQuery(api.myFunctions.getAttendanceByMonth, {
      userId: profile?.id,
      start: startOfDay(addDays(addMonths(month, -1), 1)).toISOString(),
      end: endOfDay(addDays(addMonths(month, 1), -1)).toISOString(),
    }) || []
  );
}

export function CalendarCaption() {
  const { month, setMonth } = useMonthStore();
  const list = useAttendanceList(month);

  // Function to navigate to previous month
  const previousMonth = () => {
    const prevMonth = new Date(month);
    prevMonth.setMonth(prevMonth.getMonth() - 1);
    setMonth(prevMonth);
  };

  // Function to navigate to next month
  const nextMonth = () => {
    const nextMonth = new Date(month);
    nextMonth.setMonth(nextMonth.getMonth() + 1);
    setMonth(nextMonth);
  };

  return (
    <>
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-medium flex gap-4 items-center">
          <span>{format(month, "MMMM")} </span>
          <span className="opacity-50 text-sm font-mono">|</span>
          <m.span
            initial={{ opacity: 0, y: 2 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="text-gray-500 text-sm font-mono"
          >
            {format_visits(list.length)}
          </m.span>
        </h2>

        <div className="flex gap-2">
          <Button
            variant="outline"
            size="icon"
            onClick={previousMonth}
            className="h-8 w-8 rounded-full"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            onClick={nextMonth}
            className="h-8 w-8 rounded-full"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
      <div className="border-b -mx-3" />
    </>
  );
}

function format_visits(count: number) {
  if (count === 0) return "zero visits";

  return `${String(count).padStart(2, "0")} visits`;
}
