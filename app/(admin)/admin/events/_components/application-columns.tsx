"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { formatDate } from "date-fns";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  Doc,
  Id,
} from "@/convex/components/eventService/_generated/dataModel";
import {
  type EventSchemaDef,
  extraSchemaFields,
  formatFieldAnswer,
} from "@/lib/event-schemas";
import {
  APPLICATION_STATUS_LABELS,
  type ApplicationStatus,
  appStatusesFor,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUSES,
  type PaymentStatus,
} from "@/lib/events";

type Application = Doc<"eventApplications">;

export function createApplicationColumns(input: {
  event: Doc<"events">;
  schema: EventSchemaDef | undefined;
  canReview: boolean;
  onStatusChange: (
    id: Id<"eventApplications">,
    status: ApplicationStatus,
  ) => void;
  onPaymentChange: (
    id: Id<"eventApplications">,
    paymentStatus: PaymentStatus,
  ) => void;
}): ColumnDef<Application>[] {
  const { event, schema, canReview, onStatusChange, onPaymentChange } = input;
  const optionLabel = (key: string) =>
    event.options.find((option) => option.key === key)?.label ?? key;
  const statuses = appStatusesFor(event.kind);
  const extraFields = extraSchemaFields(schema);

  return [
    {
      id: "applied",
      header: "Applied",
      cell: ({ row }) =>
        formatDate(row.original._creationTime, "dd MMM yyyy, HH:mm"),
    },
    {
      id: "name",
      header: "Name",
      cell: ({ row }) => (
        <span className="font-medium">{row.original.name}</span>
      ),
    },
    {
      id: "phone",
      header: "WhatsApp",
      cell: ({ row }) => (
        <a
          className="underline underline-offset-4"
          href={`https://wa.me/${row.original.phone}`}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(event) => event.stopPropagation()}
        >
          {row.original.phone}
        </a>
      ),
    },
    {
      id: "email",
      header: "Email",
      cell: ({ row }) => row.original.email ?? "—",
    },
    {
      id: "option",
      header: "Option",
      cell: ({ row }) => optionLabel(row.original.optionKey),
    },
    ...extraFields.map<ColumnDef<Application>>((field) => ({
      id: field.key,
      header: field.label,
      cell: ({ row }) =>
        formatFieldAnswer(field, row.original.answers[field.key]) || "—",
    })),
    {
      id: "status",
      header: "Status",
      cell: ({ row }) =>
        canReview ? (
          <Select
            value={row.original.status}
            onValueChange={(value) =>
              onStatusChange(row.original._id, value as ApplicationStatus)
            }
          >
            <SelectTrigger
              size="sm"
              className="w-36"
              onClick={(event) => event.stopPropagation()}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {statuses.map((status) => (
                <SelectItem key={status} value={status}>
                  {APPLICATION_STATUS_LABELS[status]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <Badge variant="outline">
            {APPLICATION_STATUS_LABELS[row.original.status]}
          </Badge>
        ),
    },
    {
      id: "paymentStatus",
      header: "Payment",
      cell: ({ row }) =>
        canReview ? (
          <Select
            value={row.original.paymentStatus}
            onValueChange={(value) =>
              onPaymentChange(row.original._id, value as PaymentStatus)
            }
          >
            <SelectTrigger
              size="sm"
              className="w-36"
              onClick={(event) => event.stopPropagation()}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PAYMENT_STATUSES.map((status) => (
                <SelectItem key={status} value={status}>
                  {PAYMENT_STATUS_LABELS[status]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <Badge variant="outline">
            {PAYMENT_STATUS_LABELS[row.original.paymentStatus]}
          </Badge>
        ),
    },
  ];
}
