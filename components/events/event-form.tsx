"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "convex/react";
import { Plus, Trash2 } from "lucide-react";
import { useFieldArray, useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/convex/_generated/api";
import type { Doc } from "@/convex/_generated/dataModel";
import { EVENT_LAYOUTS, EVENT_SCHEMAS } from "@/lib/event-schemas";
import {
  CAPACITY_POLICIES,
  CAPACITY_POLICY_LABELS,
  type CapacityPolicy,
  DEFAULT_EVENT_TIMEZONE,
  DEFAULT_REMINDER_HOUR,
  defaultCapacityPolicyFor,
  EVENT_KIND_LABELS,
  EVENT_KINDS,
  EVENT_STATUS_LABELS,
  EVENT_STATUSES,
  type EventKind,
  type EventStatus,
} from "@/lib/events";

const optionSchema = z.object({
  key: z.string().trim().min(1, "Key is required"),
  label: z.string().trim().min(1, "Label is required"),
  capacity: z.number().int().min(0, "Capacity cannot be negative"),
  fee: z.number().min(0, "Fee cannot be negative"),
});

const eventFormSchema = z.object({
  slug: z
    .string()
    .trim()
    .regex(
      /^[a-z0-9]+(-[a-z0-9]+)*$/,
      "Use lowercase words separated by dashes",
    ),
  title: z.string().trim().min(1, "Title is required"),
  kind: z.enum(EVENT_KINDS),
  status: z.enum(EVENT_STATUSES),
  dates: z.string().trim().min(1, "Dates are required"),
  timeLabel: z.string().trim().min(1, "Time is required"),
  timezone: z.string().trim().min(1, "Timezone is required"),
  venue: z.string().trim().min(1, "Venue is required"),
  mapUrl: z.string().trim().optional(),
  applyDeadline: z
    .string()
    .min(1, "Apply deadline is required")
    .refine(
      (value) => !Number.isNaN(new Date(value).getTime()),
      "Enter a valid date and time",
    ),
  capacityPolicy: z.enum(CAPACITY_POLICIES),
  options: z.array(optionSchema).min(1, "Add at least one attendance option"),
  schemaKey: z.string().min(1, "Pick a form schema"),
  layoutKey: z.string().min(1, "Pick a layout"),
  reminderHourLocal: z
    .string()
    .trim()
    .refine(
      (value) =>
        value === "" ||
        (/^\d{1,2}$/.test(value) && Number(value) >= 0 && Number(value) <= 23),
      "Hour must be between 0 and 23",
    ),
  reminderCopy: z.object({
    twoDays: z.string(),
    oneDay: z.string(),
  }),
  instructorIds: z.array(z.string()),
});

export type EventFormValues = z.infer<typeof eventFormSchema>;

export type EventPayload = {
  slug: string;
  title: string;
  kind: EventKind;
  status: EventStatus;
  dates: string;
  timeLabel: string;
  timezone: string;
  venue: string;
  mapUrl?: string;
  applyDeadline: number;
  options: { key: string; label: string; capacity: number; fee: number }[];
  capacityPolicy: CapacityPolicy;
  reminderHourLocal?: number;
  reminderCopy?: { twoDays?: string; oneDay?: string };
  schemaKey: string;
  layoutKey: string;
  instructorIds: string[];
};

export const eventFormDefaultState: EventFormValues = {
  slug: "",
  title: "",
  kind: "course",
  status: "draft",
  dates: "",
  timeLabel: "",
  timezone: DEFAULT_EVENT_TIMEZONE,
  venue: "",
  mapUrl: "",
  applyDeadline: "",
  capacityPolicy: "allow",
  options: [
    { key: "general", label: "General admission", capacity: 20, fee: 0 },
  ],
  schemaKey: "course-generic",
  layoutKey: "course",
  reminderHourLocal: String(DEFAULT_REMINDER_HOUR),
  reminderCopy: { twoDays: "", oneDay: "" },
  instructorIds: [],
};

function toDateTimeLocal(ms: number): string {
  const date = new Date(ms);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function toggleId(ids: string[], id: string, enabled: boolean): string[] {
  if (!enabled) return ids.filter((current) => current !== id);
  return ids.includes(id) ? ids : [...ids, id];
}

export function eventToFormValues(event: Doc<"events">): EventFormValues {
  return {
    slug: event.slug,
    title: event.title,
    kind: event.kind,
    status: event.status,
    dates: event.dates,
    timeLabel: event.timeLabel,
    timezone: event.timezone,
    venue: event.venue,
    mapUrl: event.mapUrl ?? "",
    applyDeadline: toDateTimeLocal(event.applyDeadline),
    capacityPolicy: event.capacityPolicy,
    options: event.options.map((option) => ({ ...option })),
    schemaKey: event.schemaKey,
    layoutKey: event.layoutKey,
    reminderHourLocal:
      event.reminderHourLocal === undefined
        ? ""
        : String(event.reminderHourLocal),
    reminderCopy: {
      twoDays: event.reminderCopy?.twoDays ?? "",
      oneDay: event.reminderCopy?.oneDay ?? "",
    },
    instructorIds: event.instructorIds,
  };
}

export function toEventPayload(values: EventFormValues): EventPayload {
  const hour = values.reminderHourLocal.trim();
  const twoDays = values.reminderCopy.twoDays.trim();
  const oneDay = values.reminderCopy.oneDay.trim();
  return {
    slug: values.slug.trim().toLowerCase(),
    title: values.title.trim(),
    kind: values.kind,
    status: values.status,
    dates: values.dates.trim(),
    timeLabel: values.timeLabel.trim(),
    timezone: values.timezone.trim(),
    venue: values.venue.trim(),
    mapUrl: values.mapUrl?.trim() || undefined,
    applyDeadline: new Date(values.applyDeadline).getTime(),
    options: values.options.map((option) => ({
      key: option.key.trim(),
      label: option.label.trim(),
      capacity: option.capacity,
      fee: option.fee,
    })),
    capacityPolicy: values.capacityPolicy,
    reminderHourLocal: hour === "" ? undefined : Number(hour),
    reminderCopy:
      twoDays || oneDay
        ? {
            twoDays: twoDays || undefined,
            oneDay: oneDay || undefined,
          }
        : undefined,
    schemaKey: values.schemaKey,
    layoutKey: values.layoutKey,
    instructorIds: values.instructorIds,
  };
}

type EventFormProps = {
  initialFormData?: EventFormValues;
  isLoading?: boolean;
  slugLocked?: boolean;
  submitLabel?: string;
  onSubmit: (payload: EventPayload) => Promise<void>;
  onCancel?: () => void;
};

export function EventForm({
  initialFormData,
  isLoading = false,
  slugLocked = false,
  submitLabel = "Save event",
  onSubmit,
  onCancel,
}: EventFormProps) {
  const form = useForm<EventFormValues>({
    resolver: zodResolver(eventFormSchema),
    defaultValues: initialFormData ?? eventFormDefaultState,
  });
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "options",
  });
  const instructors = useQuery(api.eventSignups.listInstructors, {});
  const kind = form.watch("kind");
  const schemaOptions = Object.entries(EVENT_SCHEMAS).filter(
    ([, schema]) => schema.kind === kind,
  );
  const pending = form.formState.isSubmitting || isLoading;

  const handleKindChange = (next: EventKind) => {
    form.setValue("kind", next, { shouldDirty: true });
    form.setValue("capacityPolicy", defaultCapacityPolicyFor(next));
    form.setValue(
      "schemaKey",
      next === "meetup" ? "meetup-generic" : "course-generic",
    );
    form.setValue("layoutKey", next);
  };

  const handleFormSubmit = form.handleSubmit(async (values) => {
    await onSubmit(toEventPayload(values));
  });

  return (
    <Form {...form}>
      <form onSubmit={handleFormSubmit}>
        <Card>
          <CardHeader>
            <CardTitle>Event details</CardTitle>
            <CardDescription>
              Dates, venue, attendance options, form schema and instructors.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-8">
            <section className="grid gap-4 md:grid-cols-2">
              <FormField
                control={form.control}
                name="title"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Title</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. 3D Crash Course" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="slug"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Slug</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="e.g. 3d-crash-course"
                        disabled={slugLocked}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="kind"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Kind</FormLabel>
                    <Select
                      value={field.value}
                      onValueChange={(value) =>
                        handleKindChange(value as EventKind)
                      }
                    >
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {EVENT_KINDS.map((value) => (
                          <SelectItem key={value} value={value}>
                            {EVENT_KIND_LABELS[value]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="status"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Status</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {EVENT_STATUSES.map((value) => (
                          <SelectItem key={value} value={value}>
                            {EVENT_STATUS_LABELS[value]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </section>

            <section className="grid gap-4 md:grid-cols-2">
              <FormField
                control={form.control}
                name="dates"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Dates</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="e.g. Mon 21 – Tue 22 Dec, 2026"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="timeLabel"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Time</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="e.g. 10:00 – 16:00 daily"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="venue"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Venue</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="e.g. InSpace HQ, Port Harcourt"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="mapUrl"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel optional>Map URL</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. /shortlinks/map" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="applyDeadline"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Apply deadline</FormLabel>
                    <FormControl>
                      <Input type="datetime-local" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="timezone"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Timezone</FormLabel>
                    <FormControl>
                      <Input placeholder="Africa/Lagos" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </section>

            <section className="space-y-4">
              <div>
                <h2 className="text-base font-medium">Attendance options</h2>
                <p className="text-sm text-muted-foreground">
                  Each option has its own capacity and fee. Fee 0 is free.
                </p>
              </div>
              <div className="space-y-3">
                {fields.map((field, index) => (
                  <div
                    key={field.id}
                    className="grid gap-3 rounded-md border p-3 md:grid-cols-[1fr_1.4fr_0.7fr_0.7fr_auto] md:items-end"
                  >
                    <FormField
                      control={form.control}
                      name={`options.${index}.key`}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Key</FormLabel>
                          <FormControl>
                            <Input placeholder="physical" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name={`options.${index}.label`}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Label</FormLabel>
                          <FormControl>
                            <Input placeholder="In person" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name={`options.${index}.capacity`}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Capacity</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              min={0}
                              value={field.value}
                              onChange={(event) =>
                                field.onChange(
                                  event.target.value === ""
                                    ? 0
                                    : Number(event.target.value),
                                )
                              }
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name={`options.${index}.fee`}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Fee (₦)</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              min={0}
                              value={field.value}
                              onChange={(event) =>
                                field.onChange(
                                  event.target.value === ""
                                    ? 0
                                    : Number(event.target.value),
                                )
                              }
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Remove option"
                      disabled={fields.length <= 1}
                      onClick={() => remove(index)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                ))}
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  append({ key: "", label: "", capacity: 10, fee: 0 })
                }
              >
                <Plus className="size-4" /> Add option
              </Button>
            </section>

            <section className="grid gap-4 md:grid-cols-2">
              <FormField
                control={form.control}
                name="capacityPolicy"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>When an option is full</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {CAPACITY_POLICIES.map((value) => (
                          <SelectItem key={value} value={value}>
                            {CAPACITY_POLICY_LABELS[value]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="schemaKey"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Form schema</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {schemaOptions.map(([key, schema]) => (
                          <SelectItem key={key} value={key}>
                            {schema.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="layoutKey"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Page layout</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {Object.entries(EVENT_LAYOUTS).map(([key, layout]) => (
                          <SelectItem key={key} value={key}>
                            {layout.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </section>

            <section className="grid gap-4 md:grid-cols-3">
              <FormField
                control={form.control}
                name="reminderHourLocal"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel optional>Reminder hour (local)</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={0}
                        max={23}
                        placeholder="18"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="reminderCopy.twoDays"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel optional>2-day reminder copy</FormLabel>
                    <FormControl>
                      <Textarea
                        rows={2}
                        placeholder="See you in two days"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="reminderCopy.oneDay"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel optional>1-day reminder copy</FormLabel>
                    <FormControl>
                      <Textarea
                        rows={2}
                        placeholder="See you tomorrow"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </section>

            <section className="space-y-3">
              <div>
                <h2 className="text-base font-medium">Instructors</h2>
                <p className="text-sm text-muted-foreground">
                  Instructors can sign in and view only their assigned events
                  and attendee rosters.
                </p>
              </div>
              <FormField
                control={form.control}
                name="instructorIds"
                render={({ field }) => (
                  <FormItem>
                    {instructors === undefined ? (
                      <p className="text-sm text-muted-foreground">
                        Loading instructors…
                      </p>
                    ) : instructors.length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        No instructors yet. Give someone the instructor role
                        under Settings → Team.
                      </p>
                    ) : (
                      <div className="grid gap-2 sm:grid-cols-2">
                        {instructors.map((instructor) => {
                          const checked = field.value.includes(instructor.id);
                          return (
                            <label
                              key={instructor.id}
                              htmlFor={`instructor-${instructor.id}`}
                              className="flex items-center gap-2 rounded-md border p-2 text-sm"
                            >
                              <Checkbox
                                id={`instructor-${instructor.id}`}
                                checked={checked}
                                onCheckedChange={(next) =>
                                  field.onChange(
                                    toggleId(
                                      field.value,
                                      instructor.id,
                                      Boolean(next),
                                    ),
                                  )
                                }
                              />
                              <span>
                                {instructor.name}
                                {instructor.email ? (
                                  <span className="block text-xs text-muted-foreground">
                                    {instructor.email}
                                  </span>
                                ) : null}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                    <FormMessage />
                  </FormItem>
                )}
              />
            </section>
          </CardContent>

          <CardFooter className="flex justify-end gap-2">
            {onCancel ? (
              <Button type="button" variant="outline" onClick={onCancel}>
                Cancel
              </Button>
            ) : null}
            <Button type="submit" disabled={pending}>
              {pending ? "Saving..." : submitLabel}
            </Button>
          </CardFooter>
        </Card>
      </form>
    </Form>
  );
}
