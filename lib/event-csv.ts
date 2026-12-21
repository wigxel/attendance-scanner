import { formatDate } from "date-fns";
import {
  type EventFieldDef,
  type EventSchemaDef,
  extraSchemaFields,
  formatFieldAnswer,
  getEventSchema,
} from "./event-schemas";

export type CsvApplication = {
  _creationTime: number;
  name: string;
  phone: string;
  email?: string;
  optionKey: string;
  status: string;
  paymentStatus: string;
  answers: Record<string, string | boolean>;
};

export type BuildApplicationsCsvInput = {
  options: readonly { key: string; label: string }[];
  schema: EventSchemaDef | undefined;
  applications: readonly CsvApplication[];
  formatTimestamp: (ms: number) => string;
};

export function csvCell(value: string): string {
  if (/[",\n]/.test(value)) {
    return `"${value.replaceAll('"', '""')}"`;
  }
  return value;
}

/**
 * Builds the per-event applications CSV from the event's option list and
 * code-defined schema, so extra columns always match the form fields.
 */
export function buildApplicationsCsv(input: BuildApplicationsCsvInput): string {
  const { options, schema, applications, formatTimestamp } = input;
  const fields = extraSchemaFields(schema);
  const optionLabel = (key: string) =>
    options.find((option) => option.key === key)?.label ?? key;
  const header = [
    "applied",
    "name",
    "phone",
    "email",
    "option",
    "status",
    "payment_status",
    ...fields.map((field) => field.key),
  ];
  const lines = applications.map((row) =>
    [
      formatTimestamp(row._creationTime),
      row.name,
      row.phone,
      row.email ?? "",
      optionLabel(row.optionKey),
      row.status,
      row.paymentStatus,
      ...fields.map((field: EventFieldDef) =>
        formatFieldAnswer(field, row.answers[field.key]),
      ),
    ]
      .map(csvCell)
      .join(","),
  );
  return [header.join(","), ...lines].join("\n");
}

export type CsvEvent = {
  slug: string;
  schemaKey: string;
  options: readonly { key: string; label: string }[];
};

/** Downloads the per-event applications CSV with schema-derived columns. */
export function downloadApplicationsCsv(
  event: CsvEvent,
  applications: readonly CsvApplication[],
): void {
  if (typeof document === "undefined") return;
  const schema = getEventSchema(event.schemaKey);
  const csv = buildApplicationsCsv({
    options: event.options,
    schema,
    applications,
    formatTimestamp: (ms) => formatDate(ms, "dd MMM yyyy, HH:mm"),
  });
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${event.slug}-applications.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}
