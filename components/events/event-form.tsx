"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "convex/react";
import { formatDate } from "date-fns";
import { Lock, Plus, Trash2 } from "lucide-react";
import { useFieldArray, useForm } from "react-hook-form";
import { z } from "zod";
import { OgImageSection } from "@/components/events/og-image-section";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { DateTimePicker } from "@/components/ui/date-time-picker";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  useFormField,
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
import type { Id } from "@/convex/_generated/dataModel";
import type { Doc as EventDoc } from "@/convex/components/eventService/_generated/dataModel";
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
  EVENT_LIMITS,
  EVENT_STATUS_LABELS,
  EVENT_STATUSES,
  type EventKind,
  type EventStatus,
  OG_DESCRIPTION_MAX_LENGTH,
  OPTION_KEY_MESSAGE,
  OPTION_KEY_PATTERN,
  slugifyEventTitle,
} from "@/lib/events";

const optionSchema = z.object({
  key: z
    .string()
    .trim()
    .min(1, "Key is required")
    .max(EVENT_LIMITS.optionKeyMax, "Key is too long")
    .regex(OPTION_KEY_PATTERN, OPTION_KEY_MESSAGE),
  label: z
    .string()
    .trim()
    .min(1, "Label is required")
    .max(EVENT_LIMITS.optionLabelMax, "Label is too long"),
  capacity: z
    .number()
    .int()
    .min(EVENT_LIMITS.minCapacity, "Capacity must be at least 1")
    .max(EVENT_LIMITS.maxCapacity, "Capacity is too high"),
  fee: z
    .number()
    .min(EVENT_LIMITS.minFee, "Fee cannot be negative")
    .max(EVENT_LIMITS.maxFee, "Fee is too high"),
});

const dateTimeInputSchema = z
  .string()
  .min(1, "Pick a date and time")
  .refine(
    (value) => !Number.isNaN(new Date(value).getTime()),
    "Enter a valid date and time",
  );

const eventFormSchema = z
  .object({
    slug: z
      .string()
      .trim()
      .max(EVENT_LIMITS.slugMax, "Slug is too long")
      .regex(
        /^[a-z0-9]+(-[a-z0-9]+)*$/,
        "Use lowercase words separated by dashes",
      ),
    title: z
      .string()
      .trim()
      .min(1, "Title is required")
      .max(EVENT_LIMITS.titleMax, "Title is too long"),
    description: z
      .string()
      .trim()
      .max(
        OG_DESCRIPTION_MAX_LENGTH,
        `Keep the description under ${OG_DESCRIPTION_MAX_LENGTH} characters`,
      )
      .optional(),
    kind: z.enum(EVENT_KINDS),
    status: z.enum(EVENT_STATUSES),
    startsAt: dateTimeInputSchema,
    endsAt: dateTimeInputSchema,
    timezone: z.string().trim().min(1, "Timezone is required"),
    venue: z
      .string()
      .trim()
      .min(1, "Venue is required")
      .max(EVENT_LIMITS.venueMax, "Venue is too long"),
    mapUrl: z.string().trim().optional(),
    applyDeadline: dateTimeInputSchema,
    capacityPolicy: z.enum(CAPACITY_POLICIES),
    options: z
      .array(optionSchema)
      .min(EVENT_LIMITS.minOptions, "Add at least one attendance option")
      .max(EVENT_LIMITS.maxOptions, "Too many attendance options"),
    schemaKey: z.string().min(1, "Pick a form schema"),
    layoutKey: z.string().min(1, "Pick a layout"),
    reminderHourLocal: z
      .string()
      .trim()
      .refine(
        (value) =>
          value === "" ||
          (/^\d{1,2}$/.test(value) &&
            Number(value) >= 0 &&
            Number(value) <= 23),
        "Hour must be between 0 and 23",
      ),
    reminderCopy: z.object({
      twoDays: z
        .string()
        .max(EVENT_LIMITS.reminderCopyMax, "Reminder copy is too long"),
      oneDay: z
        .string()
        .max(EVENT_LIMITS.reminderCopyMax, "Reminder copy is too long"),
    }),
    instructorIds: z.array(z.string()),
    ogImageId: z.string().optional(),
  })
  .superRefine((values, ctx) => {
    const start = new Date(values.startsAt).getTime();
    const end = new Date(values.endsAt).getTime();
    if (!Number.isNaN(start) && !Number.isNaN(end) && end <= start) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endsAt"],
        message: "End must be after start",
      });
    }
    const seenKeys = new Set<string>();
    values.options.forEach((option, index) => {
      const key = option.key.trim();
      if (seenKeys.has(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["options", index, "key"],
          message: "Option keys must be unique",
        });
      }
      seenKeys.add(key);
    });
  });

export type EventFormValues = z.infer<typeof eventFormSchema>;

export type EventPayload = {
  slug: string;
  title: string;
  description?: string;
  kind: EventKind;
  status: EventStatus;
  startsAt: number;
  endsAt: number;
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
  ogImageId?: Id<"_storage">;
};

export const eventFormDefaultState: EventFormValues = {
  slug: "",
  title: "",
  description: "",
  kind: "course",
  status: "draft",
  startsAt: "",
  endsAt: "",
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
  ogImageId: "",
};

function toDateTimeLocal(ms: number): string {
  const date = new Date(ms);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromDateTimeLocal(value: string): Date | undefined {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function formatDateTimeLocal(value: string): string {
  const date = fromDateTimeLocal(value);
  return date ? formatDate(date, "dd MMM yyyy, HH:mm") : "";
}

function formatDateRange(startsAt: string, endsAt: string): string {
  const start = formatDateTimeLocal(startsAt);
  const end = formatDateTimeLocal(endsAt);
  if (start && end) return `${start} → ${end}`;
  return start || end;
}

function toggleId(ids: string[], id: string, enabled: boolean): string[] {
  if (!enabled) return ids.filter((current) => current !== id);
  return ids.includes(id) ? ids : [...ids, id];
}

function DateTimePickerInput({
  label,
  value,
  onChange,
  defaultTime,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  defaultTime?: string;
}) {
  const { formItemId } = useFormField();
  return (
    <>
      <FormLabel>{label}</FormLabel>
      <DateTimePicker
        id={formItemId}
        value={fromDateTimeLocal(value)}
        defaultTime={defaultTime}
        onChange={(date) =>
          onChange(date ? toDateTimeLocal(date.getTime()) : "")
        }
      />
      <FormMessage />
    </>
  );
}

export function eventToFormValues(event: EventDoc<"events">): EventFormValues {
  return {
    slug: event.slug,
    title: event.title,
    description: event.description ?? "",
    kind: event.kind,
    status: event.status,
    startsAt: toDateTimeLocal(event.startsAt),
    endsAt: toDateTimeLocal(event.endsAt),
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
    ogImageId: event.ogImageId ?? "",
  };
}

export function toEventPayload(values: EventFormValues): EventPayload {
  const hour = values.reminderHourLocal.trim();
  const twoDays = values.reminderCopy.twoDays.trim();
  const oneDay = values.reminderCopy.oneDay.trim();
  return {
    slug: values.slug.trim().toLowerCase(),
    title: values.title.trim(),
    description: values.description?.trim() || undefined,
    kind: values.kind,
    status: values.status,
    startsAt: new Date(values.startsAt).getTime(),
    endsAt: new Date(values.endsAt).getTime(),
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
    ogImageId: (values.ogImageId?.trim() || undefined) as
      | Id<"_storage">
      | undefined,
  };
}

type EventFormProps = {
  initialFormData?: EventFormValues;
  isLoading?: boolean;
  slugLocked?: boolean;
  kindLocked?: boolean;
  lockedOptionKeys?: string[];
  submitLabel?: string;
  onSubmit: (payload: EventPayload) => Promise<void>;
  onCancel?: () => void;
};

function LockedFieldLabel({
  label,
  locked,
}: {
  label: string;
  locked: boolean;
}) {
  return (
    <FormLabel>
      <span className="inline-flex items-center gap-1.5">
        {label}
        {locked ? (
          <>
            <Lock
              className="size-3.5 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <span className="sr-only"> locked</span>
          </>
        ) : null}
      </span>
    </FormLabel>
  );
}

export function EventForm({
  initialFormData,
  isLoading = false,
  slugLocked = false,
  kindLocked = false,
  lockedOptionKeys = [],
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
  const shareTitle = form.watch("title").trim() || "Event title";
  const shareDescription =
    form.watch("description")?.trim() ||
    [
      formatDateRange(form.watch("startsAt"), form.watch("endsAt")),
      form.watch("venue").trim(),
    ]
      .filter(Boolean)
      .join(" · ") ||
    "Add a short description to see how the link previews.";
  const shareUrl = `/events/${form.watch("slug").trim() || "your-event"}`;
  const descriptionLength = form.watch("description")?.length ?? 0;
  const schemaOptions = Object.entries(EVENT_SCHEMAS).filter(
    ([, schema]) => schema.kind === kind,
  );
  const pending = form.formState.isSubmitting || isLoading;

  const handleKindChange = (next: EventKind) => {
    if (kindLocked) return;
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
        <div className="grid gap-6 lg:grid-cols-[minmax(0,6fr)_3fr] lg:items-start">
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Event details</CardTitle>
                <CardDescription>
                  How this event is named and where it sits in its lifecycle.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <FormField
                  control={form.control}
                  name="title"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Title</FormLabel>
                      <FormControl>
                        <Input
                          maxLength={EVENT_LIMITS.titleMax}
                          placeholder="3D Crash Course"
                          {...field}
                          onChange={(event) => {
                            field.onChange(event);
                            if (!slugLocked) {
                              form.setValue(
                                "slug",
                                slugifyEventTitle(event.target.value),
                                { shouldDirty: true },
                              );
                            }
                          }}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel optional>Short description</FormLabel>
                      <FormControl>
                        <Textarea
                          rows={3}
                          maxLength={OG_DESCRIPTION_MAX_LENGTH}
                          placeholder="Two days in Port Harcourt learning 3D animation with AI"
                          {...field}
                        />
                      </FormControl>
                      <p className="text-right text-xs text-muted-foreground">
                        {descriptionLength}/{OG_DESCRIPTION_MAX_LENGTH}{" "}
                        characters
                      </p>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="slug"
                  render={({ field }) => (
                    <FormItem>
                      <LockedFieldLabel label="Slug" locked={slugLocked} />
                      <FormControl>
                        <Input
                          {...field}
                          maxLength={EVENT_LIMITS.slugMax}
                          placeholder="3d-crash-course"
                          readOnly={slugLocked}
                          aria-readonly={slugLocked}
                          className={slugLocked ? "bg-muted" : undefined}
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
                      <LockedFieldLabel label="Kind" locked={kindLocked} />
                      <Select
                        value={field.value}
                        disabled={kindLocked}
                        onValueChange={(value) =>
                          handleKindChange(value as EventKind)
                        }
                      >
                        <FormControl>
                          <SelectTrigger
                            className={
                              kindLocked ? "w-full bg-muted" : "w-full"
                            }
                          >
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
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                      >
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
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Schedule & venue</CardTitle>
                <CardDescription>
                  When and where the event happens, and when applications close.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="startsAt"
                    render={({ field }) => (
                      <FormItem>
                        <DateTimePickerInput
                          label="Starts"
                          value={field.value}
                          onChange={field.onChange}
                        />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="endsAt"
                    render={({ field }) => (
                      <FormItem>
                        <DateTimePickerInput
                          label="Ends"
                          value={field.value}
                          onChange={field.onChange}
                        />
                      </FormItem>
                    )}
                  />
                </div>
                <FormField
                  control={form.control}
                  name="venue"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Venue</FormLabel>
                      <FormControl>
                        <Input
                          maxLength={EVENT_LIMITS.venueMax}
                          placeholder="InSpace HQ, Port Harcourt"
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
                        <Input placeholder="/shortlinks/map" {...field} />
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
                      <DateTimePickerInput
                        label="Apply deadline"
                        value={field.value}
                        defaultTime="23:59"
                        onChange={field.onChange}
                      />
                    </FormItem>
                  )}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Attendance options</CardTitle>
                <CardDescription>
                  Each option has its own capacity and fee. Fee 0 is free.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-3">
                  {fields.map((field, index) => {
                    const optionKeyLocked = lockedOptionKeys.includes(
                      field.key.trim(),
                    );
                    return (
                      <div
                        key={field.id}
                        className="space-y-4 rounded-md border p-4"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-medium">
                            Option {index + 1}
                          </p>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label="Remove option"
                            disabled={fields.length <= 1 || optionKeyLocked}
                            onClick={() => remove(index)}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                        <FormField
                          control={form.control}
                          name={`options.${index}.key`}
                          render={({ field }) => (
                            <FormItem>
                              <LockedFieldLabel
                                label="Key"
                                locked={optionKeyLocked}
                              />
                              <FormControl>
                                <Input
                                  {...field}
                                  placeholder="physical"
                                  maxLength={EVENT_LIMITS.optionKeyMax}
                                  readOnly={optionKeyLocked}
                                  aria-readonly={optionKeyLocked}
                                  className={
                                    optionKeyLocked ? "bg-muted" : undefined
                                  }
                                />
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
                                <Input
                                  placeholder="In person"
                                  maxLength={EVENT_LIMITS.optionLabelMax}
                                  {...field}
                                />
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
                                  min={EVENT_LIMITS.minCapacity}
                                  max={EVENT_LIMITS.maxCapacity}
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
                                  min={EVENT_LIMITS.minFee}
                                  max={EVENT_LIMITS.maxFee}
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
                      </div>
                    );
                  })}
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
                <FormField
                  control={form.control}
                  name="capacityPolicy"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>When an option is full</FormLabel>
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                      >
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
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Registration & reminders</CardTitle>
                <CardDescription>
                  Choose the code-defined signup form and page layout, and set
                  the reminder schedule.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <FormField
                  control={form.control}
                  name="schemaKey"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Form schema</FormLabel>
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                      >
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
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                      >
                        <FormControl>
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {Object.entries(EVENT_LAYOUTS).map(
                            ([key, layout]) => (
                              <SelectItem key={key} value={key}>
                                {layout.label}
                              </SelectItem>
                            ),
                          )}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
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
                          maxLength={EVENT_LIMITS.reminderCopyMax}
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
                          maxLength={EVENT_LIMITS.reminderCopyMax}
                          placeholder="See you tomorrow"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Instructors</CardTitle>
                <CardDescription>
                  Instructors can sign in and view only their assigned events
                  and attendee rosters.
                </CardDescription>
              </CardHeader>
              <CardContent>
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
                        <div className="space-y-2">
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
              </CardContent>
            </Card>
          </div>

          <aside className="">
            <FormField
              control={form.control}
              name="ogImageId"
              render={({ field }) => (
                <FormItem>
                  <OgImageSection
                    value={field.value}
                    onChange={field.onChange}
                    title={shareTitle}
                    description={shareDescription}
                    url={shareUrl}
                  />
                  <FormMessage />
                </FormItem>
              )}
            />
          </aside>
        </div>

        <div className="mt-6 flex justify-end gap-2">
          {onCancel ? (
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancel
            </Button>
          ) : null}
          <Button type="submit" disabled={pending}>
            {pending ? "Saving..." : submitLabel}
          </Button>
        </div>
      </form>
    </Form>
  );
}
