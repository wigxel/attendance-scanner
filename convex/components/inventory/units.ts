import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { mutation, query } from "./_generated/server";
import { DEFAULT_UNIT_NAMES } from "./defaultUnits";

export function normalise(value: string) {
  return value.trim().toLowerCase();
}

function ensureName(name: string) {
  const trimmed = name.trim();
  if (!trimmed) throw new ConvexError("Unit name is required.");
  return trimmed;
}

async function ensureNoDuplicateName(
  ctx: QueryCtx | MutationCtx,
  name: string,
  ignoreId?: Id<"units">,
) {
  const units = await ctx.db.query("units").collect();
  const duplicate = units.some(
    (other) =>
      other._id !== ignoreId && normalise(other.name) === normalise(name),
  );
  if (duplicate)
    throw new ConvexError(`A unit named "${name}" already exists.`);
}

export const list = query({
  args: { includeArchived: v.optional(v.boolean()) },
  handler: async (ctx, { includeArchived }) => {
    const units = await ctx.db.query("units").collect();
    return units
      .filter((unit) => includeArchived || unit.active)
      .sort((a, b) => normalise(a.name).localeCompare(normalise(b.name)));
  },
});

export const create = mutation({
  args: {
    callerId: v.string(),
    name: v.string(),
    abbreviation: v.optional(v.string()),
  },
  handler: async (ctx, { name, abbreviation }) => {
    const trimmed = ensureName(name);
    await ensureNoDuplicateName(ctx, trimmed);

    return await ctx.db.insert("units", {
      name: trimmed,
      abbreviation: abbreviation?.trim() || undefined,
      active: true,
      createdAt: new Date().toISOString(),
    });
  },
});

export const rename = mutation({
  args: {
    unitId: v.id("units"),
    name: v.string(),
    abbreviation: v.optional(v.string()),
  },
  handler: async (ctx, { unitId, name, abbreviation }) => {
    const unit = await ctx.db.get(unitId);
    if (!unit) throw new ConvexError("Unit not found.");

    const trimmed = ensureName(name);
    await ensureNoDuplicateName(ctx, trimmed, unitId);

    await ctx.db.patch(unitId, {
      name: trimmed,
      abbreviation: abbreviation?.trim() || undefined,
    });
  },
});

export const archive = mutation({
  args: { unitId: v.id("units") },
  handler: async (ctx, { unitId }) => {
    const unit = await ctx.db.get(unitId);
    if (!unit) throw new ConvexError("Unit not found.");

    const usedByActiveProduct = await ctx.db
      .query("products")
      .withIndex("by_base_unit", (q) => q.eq("baseUnitId", unitId))
      .filter((q) => q.eq(q.field("active"), true))
      .first();

    if (usedByActiveProduct) {
      throw new ConvexError(
        `"${unit.name}" is the base unit of an active product and cannot be archived.`,
      );
    }

    await ctx.db.patch(unitId, { active: false });
  },
});

export const seedDefaultUnits = mutation({
  args: {},
  handler: async (ctx) => {
    const units = await ctx.db.query("units").collect();
    const known = new Set(units.map((unit) => normalise(unit.name)));

    let added = 0;
    for (const name of DEFAULT_UNIT_NAMES) {
      if (known.has(name)) continue;
      await ctx.db.insert("units", {
        name,
        active: true,
        createdAt: new Date().toISOString(),
      });
      added++;
    }

    return added;
  },
});
