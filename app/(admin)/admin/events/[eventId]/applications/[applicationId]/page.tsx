"use client";

import { useQuery } from "convex/react";
import { formatDate } from "date-fns";
import { useParams } from "next/navigation";
import { RoleHasCSR } from "@/components/RoleHasCSR";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { DataList } from "@/components/ui/data-list";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import {
  extraSchemaFields,
  formatFieldAnswer,
  getEventSchema,
} from "@/lib/event-schemas";
import {
  APPLICATION_STATUS_LABELS,
  EVENT_PRIVILEGES,
  PAYMENT_STATUS_LABELS,
} from "@/lib/events";

const formatNaira = (fee: number) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(fee);

function ApplicationDetailContent() {
  const params = useParams<{ eventId: string; applicationId: string }>();
  const events = useQuery(api.eventSignups.listEvents, {});
  const event = events?.find((row) => String(row._id) === params.eventId);
  const applications = useQuery(
    api.eventSignups.listEventApplications,
    event ? { eventId: event._id } : "skip",
  );

  if (events === undefined || (event && applications === undefined)) {
    return <Skeleton className="h-[60svh] w-full" />;
  }
  if (!event) {
    return (
      <p className="p-8 text-sm text-muted-foreground">Event not found.</p>
    );
  }

  const application = applications?.find(
    (row) => String(row._id) === params.applicationId,
  );
  if (!application) {
    return (
      <p className="p-8 text-sm text-muted-foreground">
        Application not found.
      </p>
    );
  }

  const option = event.options.find(
    (entry) => entry.key === application.optionKey,
  );
  const schema = getEventSchema(event.schemaKey);
  const extraAnswers = extraSchemaFields(schema);

  return (
    <div className="space-y-6 p-4 md:p-8">
      <div className="space-y-1 px-6">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold tracking-tight">
            {application.name}
          </h1>
          <Badge variant="outline">
            {APPLICATION_STATUS_LABELS[application.status]}
          </Badge>
          <Badge variant="outline">
            {PAYMENT_STATUS_LABELS[application.paymentStatus]}
          </Badge>
        </div>
        <p className="text-sm text-muted-foreground">{event.title}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Application</CardTitle>
          <CardDescription>
            Submitted{" "}
            {formatDate(application._creationTime, "dd MMM yyyy, HH:mm")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DataList>
            <DataList.Item label="Name">{application.name}</DataList.Item>
            <DataList.Item label="WhatsApp">
              <a
                className="underline underline-offset-4"
                href={`https://wa.me/${application.phone}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                {application.phone}
              </a>
            </DataList.Item>
            <DataList.Item label="Email">
              {application.email ?? "—"}
            </DataList.Item>
            <DataList.Item label="Option">
              {option ? option.label : application.optionKey}
            </DataList.Item>
            <DataList.Item label="Fee" className="tabular-nums">
              {option ? formatNaira(option.fee) : "—"}
            </DataList.Item>
            {extraAnswers.map((field) => (
              <DataList.Item key={field.key} label={field.label}>
                {formatFieldAnswer(field, application.answers[field.key]) ||
                  "—"}
              </DataList.Item>
            ))}
          </DataList>
        </CardContent>
      </Card>
    </div>
  );
}

export default function EventApplicationPage() {
  return (
    <RoleHasCSR
      privileges={[
        EVENT_PRIVILEGES.manage,
        EVENT_PRIVILEGES.review,
        EVENT_PRIVILEGES.view,
      ]}
      require="any"
      fallback={
        <p className="p-8 text-sm text-muted-foreground">
          You do not have access to event applications.
        </p>
      }
    >
      <ApplicationDetailContent />
    </RoleHasCSR>
  );
}
