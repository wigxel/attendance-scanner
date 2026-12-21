import type { EventKind } from "./events";

/**
 * Code-defined event form schemas and page layouts (no form builder in v1).
 * The admin UI reads these to render schema/layout pickers, dynamic
 * application columns and CSV exports; the public form will read the same
 * definitions.
 */
export const EVENT_FIELD_TYPES = [
  "text",
  "textarea",
  "select",
  "checkbox",
] as const;
export type EventFieldType = (typeof EVENT_FIELD_TYPES)[number];

export type EventFieldDef = {
  key: string;
  label: string;
  type: EventFieldType;
  required?: boolean;
  options?: readonly string[];
};

export type EventSchemaDef = {
  label: string;
  kind: EventKind;
  fields: readonly EventFieldDef[];
};

const AGE_RANGE_OPTIONS = ["16-17", "18-24", "25-34", "35+"] as const;

export const EVENT_SCHEMAS = {
  "course-generic": {
    label: "Generic course form",
    kind: "course",
    fields: [
      { key: "name", label: "Name", type: "text", required: true },
      { key: "phone", label: "WhatsApp number", type: "text", required: true },
      { key: "email", label: "Email", type: "text" },
      {
        key: "ageRange",
        label: "Age range",
        type: "select",
        required: true,
        options: AGE_RANGE_OPTIONS,
      },
    ],
  },
  "meetup-generic": {
    label: "Generic meetup form",
    kind: "meetup",
    fields: [
      { key: "name", label: "Name", type: "text", required: true },
      { key: "phone", label: "WhatsApp number", type: "text", required: true },
      { key: "email", label: "Email", type: "text", required: true },
      {
        key: "ageRange",
        label: "Age range",
        type: "select",
        required: true,
        options: AGE_RANGE_OPTIONS,
      },
    ],
  },
  "3d-crash-course": {
    label: "3D crash course form",
    kind: "course",
    fields: [
      { key: "name", label: "Name", type: "text", required: true },
      { key: "phone", label: "WhatsApp number", type: "text", required: true },
      { key: "email", label: "Email", type: "text" },
      { key: "city", label: "City", type: "text", required: true },
      {
        key: "ageRange",
        label: "Age range",
        type: "select",
        required: true,
        options: AGE_RANGE_OPTIONS,
      },
      {
        key: "hasLaptop",
        label: "Has a laptop",
        type: "checkbox",
        required: true,
      },
      {
        key: "canInstall",
        label: "Can install software",
        type: "checkbox",
        required: true,
      },
      {
        key: "blenderLevel",
        label: "Blender level",
        type: "select",
        required: true,
        options: ["none", "basics", "model"],
      },
    ],
  },
} as const satisfies Record<string, EventSchemaDef>;

export type EventSchemaKey = keyof typeof EVENT_SCHEMAS;

export const EVENT_LAYOUTS = {
  course: { label: "Generic course page" },
  meetup: { label: "Generic meetup page" },
  "3d-crash-course": { label: "3D crash course page" },
} as const satisfies Record<string, { label: string }>;

export type EventLayoutKey = keyof typeof EVENT_LAYOUTS;

/** Fields stored on the application row itself, not in `answers`. */
const TOP_LEVEL_KEYS = new Set(["name", "phone", "email"]);

export function getEventSchema(key: string): EventSchemaDef | undefined {
  return (EVENT_SCHEMAS as Record<string, EventSchemaDef>)[key];
}

export function getEventLayout(key: string) {
  return (EVENT_LAYOUTS as Record<string, { label: string }>)[key];
}

/** Schema fields whose answers live in the application's `answers` record. */
export function extraSchemaFields(
  schema: EventSchemaDef | undefined,
): EventFieldDef[] {
  return schema?.fields.filter((field) => !TOP_LEVEL_KEYS.has(field.key)) ?? [];
}

export function formatFieldAnswer(
  field: EventFieldDef,
  value: string | boolean | undefined,
): string {
  if (value === undefined || value === "") return "";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  const text = String(value);
  if (field.type === "select" && field.key === "blenderLevel") {
    return text.charAt(0).toUpperCase() + text.slice(1);
  }
  return text;
}
