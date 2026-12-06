import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { mutation, query } from "./_generated/server";
import { normalise } from "./units";

function ensureName(name: string) {
  const trimmed = name.trim();
  if (!trimmed) throw new ConvexError("Supplier name is required.");
  return trimmed;
}

function clean(value: string | undefined) {
  return value?.trim() || undefined;
}

async function ensureNoDuplicateName(
  ctx: QueryCtx | MutationCtx,
  name: string,
  ignoreId?: Id<"suppliers">,
) {
  const suppliers = await ctx.db.query("suppliers").collect();
  const duplicate = suppliers.some(
    (other) =>
      other._id !== ignoreId && normalise(other.name) === normalise(name),
  );
  if (duplicate)
    throw new ConvexError(`A supplier named "${name}" already exists.`);
}

export const list = query({
  args: {
    search: v.optional(v.string()),
    includeArchived: v.optional(v.boolean()),
  },
  handler: async (ctx, { search, includeArchived }) => {
    const term = search?.trim().toLowerCase();
    const suppliers = await ctx.db.query("suppliers").collect();

    return suppliers
      .filter((supplier) => includeArchived || supplier.active)
      .filter(
        (supplier) =>
          !term ||
          normalise(supplier.name).includes(term) ||
          normalise(supplier.phone ?? "").includes(term),
      )
      .sort((a, b) => normalise(a.name).localeCompare(normalise(b.name)));
  },
});

export const create = mutation({
  args: {
    callerId: v.string(),
    name: v.string(),
    phone: v.optional(v.string()),
    contactName: v.optional(v.string()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const name = ensureName(args.name);
    await ensureNoDuplicateName(ctx, name);

    return await ctx.db.insert("suppliers", {
      name,
      phone: clean(args.phone),
      contactName: clean(args.contactName),
      notes: clean(args.notes),
      active: true,
      createdAt: new Date().toISOString(),
    });
  },
});

export const update = mutation({
  args: {
    supplierId: v.id("suppliers"),
    name: v.string(),
    phone: v.optional(v.string()),
    contactName: v.optional(v.string()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const supplier = await ctx.db.get(args.supplierId);
    if (!supplier) throw new ConvexError("Supplier not found.");

    const name = ensureName(args.name);
    await ensureNoDuplicateName(ctx, name, args.supplierId);

    await ctx.db.patch(args.supplierId, {
      name,
      phone: clean(args.phone),
      contactName: clean(args.contactName),
      notes: clean(args.notes),
    });
  },
});

export const archive = mutation({
  args: { supplierId: v.id("suppliers") },
  handler: async (ctx, { supplierId }) => {
    const supplier = await ctx.db.get(supplierId);
    if (!supplier) throw new ConvexError("Supplier not found.");
    await ctx.db.patch(supplierId, { active: false });
  },
});
