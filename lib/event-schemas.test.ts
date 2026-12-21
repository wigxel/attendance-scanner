import { describe, expect, it } from "vitest";
import { ADMIN_NAV_ITEMS } from "./admin-nav";
import { buildApplicationsCsv } from "./event-csv";
import {
  EVENT_SCHEMAS,
  extraSchemaFields,
  formatFieldAnswer,
  getEventSchema,
} from "./event-schemas";

describe("event-schemas", () => {
  it("keeps name, phone and email out of the dynamic answer columns", () => {
    const schema = getEventSchema("3d-crash-course");
    const keys = extraSchemaFields(schema).map((field) => field.key);
    expect(keys).toEqual([
      "city",
      "ageRange",
      "hasLaptop",
      "canInstall",
      "blenderLevel",
    ]);
  });

  it("formats boolean and select answers for display", () => {
    const schema = EVENT_SCHEMAS["3d-crash-course"];
    const laptop = schema.fields.find((field) => field.key === "hasLaptop");
    const blender = schema.fields.find((field) => field.key === "blenderLevel");
    if (!laptop || !blender) throw new Error("schema fields missing");
    expect(formatFieldAnswer(laptop, true)).toBe("Yes");
    expect(formatFieldAnswer(laptop, false)).toBe("No");
    expect(formatFieldAnswer(blender, "model")).toBe("Model");
    expect(formatFieldAnswer(blender, undefined)).toBe("");
  });
});

describe("buildApplicationsCsv", () => {
  it("derives extra columns from the event schema and quotes cells", () => {
    const csv = buildApplicationsCsv({
      options: [{ key: "onsite", label: "Onsite" }],
      schema: getEventSchema("meetup-generic"),
      applications: [
        {
          _creationTime: 0,
          name: "Ada, Wokoma",
          phone: "+2348030000000",
          email: "ada@example.com",
          optionKey: "onsite",
          status: "confirmed",
          paymentStatus: "not_required",
          answers: { ageRange: "18-24" },
        },
      ],
      formatTimestamp: () => "01 Jan 2027, 10:00",
    });
    const [header, row] = csv.split("\n");
    expect(header).toBe(
      "applied,name,phone,email,option,status,payment_status,ageRange",
    );
    expect(row).toBe(
      '"01 Jan 2027, 10:00","Ada, Wokoma",+2348030000000,ada@example.com,Onsite,confirmed,not_required,18-24',
    );
  });
});

describe("ADMIN_NAV_ITEMS", () => {
  it("gates Events behind the event privileges and not other items", () => {
    const events = ADMIN_NAV_ITEMS.find((item) => item.name === "Events");
    expect(events?.href).toBe("/admin/events");
    expect(events?.privileges).toEqual([
      "events:manage",
      "events:review",
      "events:notify",
      "events:view",
    ]);
    const others = ADMIN_NAV_ITEMS.filter((item) => item.name !== "Events");
    for (const item of others) {
      expect(item.privileges.some((p) => p.startsWith("events:"))).toBe(false);
    }
  });
});
