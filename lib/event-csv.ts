import {
  type EventFieldDef,
  type EventSchemaDef,
  extraSchemaFields,
  formatFieldAnswer,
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
