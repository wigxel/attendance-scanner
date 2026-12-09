import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const mode = v.union(v.literal("physical"), v.literal("virtual"));

export const ageRange = v.union(
  v.literal("16-17"),
  v.literal("18-24"),
  v.literal("25-34"),
  v.literal("35+"),
);

export const blenderLevel = v.union(
  v.literal("none"),
  v.literal("basics"),
  v.literal("model"),
);

export const status = v.union(
  v.literal("new"),
  v.literal("chatted"),
  v.literal("confirmed"),
  v.literal("skipped"),
);

export const applicationFields = {
  name: v.string(),
  // E.164 normalised by the app layer before reaching here.
  phone: v.string(),
  email: v.optional(v.string()),
  city: v.string(),
  ageRange,
  mode,
  hasLaptop: v.boolean(),
  canInstall: v.boolean(),
  blenderLevel,
  status,
};

// One row per application. `by_phone` keeps a person from applying twice;
// review state lives on the row itself so the admin list and the CSV export
// read the same thing.
const applications = defineTable(applicationFields)
  .index("by_phone", ["phone"])
  .index("by_status", ["status"]);

export default defineSchema({ applications });
