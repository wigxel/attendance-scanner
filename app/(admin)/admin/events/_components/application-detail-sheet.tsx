"use client";

import { formatDate } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { DataList } from "@/components/ui/data-list";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { Doc } from "@/convex/components/eventService/_generated/dataModel";
import {
  extraSchemaFields,
  formatFieldAnswer,
  getEventSchema,
} from "@/lib/event-schemas";
import { APPLICATION_STATUS_LABELS, PAYMENT_STATUS_LABELS } from "@/lib/events";

const formatNaira = (fee: number) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(fee);

const linkClass = "underline underline-offset-4";

// Status colors carry meaning, not action — read-only chips.
const applicationStatusVariants = {
  new: "warning",
  chatted: "info",
  confirmed: "success",
  skipped: "outline",
  waitlisted: "secondary",
} as const;

const paymentStatusVariants = {
  not_required: "outline",
  unpaid: "destructive",
  paid: "success",
  waived: "info",
} as const;

type Event = Doc<"events">;
type Application = Doc<"eventApplications">;

export function ApplicationDetailSheet({
  event,
  application,
  onClose,
}: {
  event: Event;
  application: Application | null;
  onClose: () => void;
}) {
  const option = application
    ? event.options.find((entry) => entry.key === application.optionKey)
    : undefined;
  const schema = getEventSchema(event.schemaKey);
  const extraAnswers = extraSchemaFields(schema);

  return (
    <Sheet
      open={application !== null}
      onOpenChange={(open) => !open && onClose()}
    >
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        {application ? (
          <>
            <SheetHeader>
              <SheetTitle>Application details</SheetTitle>
              <SheetDescription className="max-w-[40ch]">
                Everything this applicant submitted for the event.
              </SheetDescription>
            </SheetHeader>
            <div className="space-y-8 px-4 pb-8">
              <DataList>
                <DataList.Item label="Applicant">
                  {application.name}
                </DataList.Item>
                <DataList.Item label="Event">{event.title}</DataList.Item>
                <DataList.Item label="Submitted">
                  {formatDate(application._creationTime, "dd MMM yyyy, HH:mm")}
                </DataList.Item>
              </DataList>
              <DataList>
                <DataList.Item label="Phone">
                  <a className={linkClass} href={`tel:${application.phone}`}>
                    {application.phone}
                  </a>
                </DataList.Item>
                <DataList.Item label="Email">
                  {application.email ? (
                    <a
                      className={linkClass}
                      href={`mailto:${application.email}`}
                    >
                      {application.email}
                    </a>
                  ) : (
                    "—"
                  )}
                </DataList.Item>
              </DataList>
              <DataList>
                <DataList.Item label="Option">
                  {option ? option.label : application.optionKey}
                </DataList.Item>
                <DataList.Item
                  label="Fee"
                  // ponytail: Geist's latin subset lacks ₦ (U+20A6), so the
                  // browser fallback renders it as a boxed glyph — pin a
                  // system font that has it. Drop if the font stack changes.
                  className="tabular-nums [font-family:system-ui,sans-serif]"
                >
                  {option ? formatNaira(option.fee) : "—"}
                </DataList.Item>
                <DataList.Item label="Status">
                  <Badge
                    variant={applicationStatusVariants[application.status]}
                  >
                    {APPLICATION_STATUS_LABELS[application.status]}
                  </Badge>
                </DataList.Item>
                <DataList.Item label="Payment">
                  <Badge
                    variant={paymentStatusVariants[application.paymentStatus]}
                  >
                    {PAYMENT_STATUS_LABELS[application.paymentStatus]}
                  </Badge>
                </DataList.Item>
              </DataList>
              {extraAnswers.length > 0 ? (
                <DataList>
                  {extraAnswers.map((field) => (
                    <DataList.Item key={field.key} label={field.label}>
                      {formatFieldAnswer(
                        field,
                        application.answers[field.key],
                      ) || "—"}
                    </DataList.Item>
                  ))}
                </DataList>
              ) : null}
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
