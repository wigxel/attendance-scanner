"use client";

import { format } from "date-fns";
import { CalendarIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

type DateTimePickerProps = {
  value?: Date;
  onChange?: (value: Date | undefined) => void;
  /** Time used when a day is first picked without an existing time. */
  defaultTime?: string;
  placeholder?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
};

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function timeString(date: Date | undefined): string {
  if (!date) return "09:00";
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function withTime(day: Date, time: string): Date {
  const [hours, minutes] = time.split(":").map(Number);
  const next = new Date(day);
  next.setHours(hours || 0, minutes || 0, 0, 0);
  return next;
}

export function DateTimePicker({
  value,
  onChange,
  defaultTime = "09:00",
  placeholder = "Pick date and time",
  disabled = false,
  id,
  className,
}: DateTimePickerProps) {
  const [open, setOpen] = useState(false);
  const time = timeString(value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          id={id}
          variant="outline"
          disabled={disabled}
          className={cn(
            "w-full justify-start text-left font-normal",
            !value && "text-muted-foreground",
            className,
          )}
        >
          <CalendarIcon />
          {value ? format(value, "dd MMM yyyy, HH:mm") : placeholder}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-0">
        <Calendar
          mode="single"
          selected={value}
          defaultMonth={value}
          onSelect={(day) => {
            if (!day) return;
            onChange?.(withTime(day, value ? timeString(value) : defaultTime));
          }}
        />
        <div className="flex items-center gap-2 border-t p-3">
          <span className="text-sm text-muted-foreground">Time</span>
          <Input
            type="time"
            value={time}
            disabled={!value}
            aria-label="Time"
            className="w-32"
            onChange={(event) => {
              if (!value) return;
              onChange?.(withTime(value, event.target.value));
            }}
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}
