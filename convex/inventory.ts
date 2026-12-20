import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import { differenceInHours } from "date-fns";
import { formatKobo } from "../lib/currency.helpers";
import { components, internal } from "./_generated/api";
import {
  type MutationCtx,
  mutation,
  type QueryCtx,
  query,
} from "./_generated/server";
import { requireAny, requirePrivilege } from "./acl";
import type { Doc } from "./components/inventory/_generated/dataModel";
import { DEFAULT_UNIT_NAMES } from "./components/inventory/defaultUnits";
import { dayBounds } from "./kpis";
import { readId } from "./myFunctions";
import { paymentChannelValidator } from "./shared";

const PRIVILEGE = "inventory:manage";
const SELL_PRIVILEGE = "inventory:sell";
const SELL_OR_MANAGE = [SELL_PRIVILEGE, PRIVILEGE];

export type StockLevel = {
  productId: string;
  name: string;
  sku?: string;
  active: boolean;
  reorderLevel: number;
  baseUnitId: string;
  baseUnitName: string;
  baseUnitAbbreviation?: string;
  quantity: number;
  status: "out" | "low" | "ok";
  lastMovementAt: string | null;
};

export type ProductMovement = Doc<"stockMovements"> & {
  recordedBy: string;
  /** The sale this row moved stock for; parsed from the note on legacy rows. */
  linkedSaleId: string | null;
  /** Customer on that sale; null when the sale or profile is gone. */
  saleCustomerName: string | null;
};

export type Supplier = Doc<"suppliers">;

export type PurchaseSummary = Doc<"purchases"> & {
  supplierName: string | null;
  lineCount: number;
  outstandingKobo: number;
};

export type PurchaseLine = Doc<"purchaseLines"> & {
  productName: string;
  unitName: string;
};

export type PurchaseDetail = {
  purchase: Doc<"purchases">;
  supplier: Doc<"suppliers"> | null;
  lines: PurchaseLine[];
  outstandingKobo: number;
};

export type PurchaseFormUnit = {
  unitId: string;
  name: string;
  abbreviation?: string;
  factorToBase: number;
};

export type PurchaseFormProduct = {
  productId: string;
  name: string;
  sku?: string;
  costPriceKobo: number;
  baseUnitId: string;
  units: PurchaseFormUnit[];
};

export type PurchaseFormData = {
  products: PurchaseFormProduct[];
  suppliers: Supplier[];
};

// Bookings and convex/schema.ts use the shared validator, which has no credit
// member: credit exists only in the inventory sale flow, so it is defined here.
const saleChannelValidator = v.union(
  v.literal("cash"),
  v.literal("pos"),
  v.literal("transfer"),
  v.literal("credit"),
  v.literal("free"),
);

/** Channel a sale was taken on. */
export type SaleChannel = "cash" | "pos" | "transfer" | "credit" | "free";

export type SaleStatus =
  | "paid"
  | "part_paid"
  | "unpaid"
  | "written_off"
  | "voided"
  | "free";

/** Money view of one sale, always derived from its payment rows. */
export type SaleBalance = {
  paidKobo: number;
  writtenOffKobo: number;
  outstandingKobo: number;
  status: SaleStatus;
};

export type RevenueChannelShare = {
  /** Free is never a money channel; it reports under givenAway. */
  channel: Exclude<SaleChannel, "free">;
  totalKobo: number;
};

export type TopProduct = {
  productId: string;
  name: string;
  unitName: string;
  quantity: number;
  revenueKobo: number;
};

export type SaleItem = {
  id: string;
  name: string;
  quantity: number;
};

export type SaleSummary = Doc<"sales"> &
  SaleBalance & {
    customerName: string | null;
    lineCount: number;
    items: SaleItem[];
  };

export type SaleLine = Doc<"saleLines"> & {
  productName: string;
  unitName: string;
};

export type SalePaymentRow = Doc<"salePayments"> & {
  /** Profile name of whoever took or reversed the money. */
  recordedByName: string;
};

export type SaleDetail = SaleBalance & {
  sale: Doc<"sales">;
  customerName: string | null;
  createdByName: string;
  lines: SaleLine[];
  payments: SalePaymentRow[];
};

/** One customer who still owes money, for the receivables screen. */
export type Receivable = {
  customerId: string;
  /** Null when the profile is gone; the UI says "Deleted customer". */
  customerName: string | null;
  totalOwedKobo: number;
  oldestUnpaidAt: string;
  /** The part of the debt on sales past their due date. */
  overdueKobo: number;
  /** Due date of the oldest overdue sale; null when nothing is overdue. */
  oldestOverdueDueDate: string | null;
  /** Days past that due date. */
  daysOverdue: number | null;
};

/** One ledger row in the withdrawal history. */
export type CashWithdrawalRow = Doc<"cashWithdrawals"> & {
  /** Profile name of whoever recorded or reversed it. */
  recordedByName: string;
  /** True for a reversal row, or a withdrawal that one already undoes. */
  reversed: boolean;
};

/** The Cash tab header: drawer figure plus range figures. */
export type CashOverview = {
  cashInHandKobo: number;
  withdrawnInRangeKobo: number;
};

export type SaleFormProduct = {
  productId: string;
  name: string;
  sku?: string;
  sellPriceKobo?: number;
  baseUnitId: string;
  /** Quantity on the shelf, in base units. */
  stockQty: number;
  units: PurchaseFormUnit[];
};

export type SaleFormData = {
  products: SaleFormProduct[];
};

export type InventoryMovementRow = {
  productId: string;
  name: string;
  unitName: string;
  purchased: number;
  used: number;
  /** Used ÷ purchased, or null when nothing was bought in the period. */
  sellThroughPercent: number | null;
};

export type InventoryMetrics = {
  range: { start: string; end: string };
  stock: {
    valueKobo: number;
    productCount: number;
    lowCount: number;
    outCount: number;
  };
  spend: {
    totalKobo: number;
    paidKobo: number;
    outstandingKobo: number;
    purchaseCount: number;
  };
  revenue: {
    /** Booked: sales stamped in the range. */
    totalKobo: number;
    /** Collected: money rows dated in the range, across all sales. */
    collectedKobo: number;
    /** Unpaid part of the sales booked in the range. */
    outstandingKobo: number;
    salesCount: number;
    byChannel: RevenueChannelShare[];
    /** Stock handed out free: excluded from booked revenue above. */
    givenAway: { count: number; valueKobo: number };
    /** Debt given up on: write-off rows dated in the range, whichever sale they belong to. */
    writtenOff: { count: number; amountKobo: number };
  };
  topProducts: TopProduct[];
  margin: {
    cogsKobo: number;
    grossMarginKobo: number;
    grossMarginPercent: number | null;
  };
  movement: InventoryMovementRow[];
};

const SALE_CHANNELS: Exclude<SaleChannel, "free">[] = [
  "cash",
  "pos",
  "transfer",
  "credit",
];

function parseDay(value: string, label: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new ConvexError(`${label} must be a date like 2026-11-06.`);
  }
  if (Number.isNaN(dayBounds(value).fromMs)) {
    throw new ConvexError(`${label} is not a real date.`);
  }
  return value;
}

/**
 * Booked money comes from the sales stamped in the range; collected money
 * comes from the payment rows dated in the range, whichever sale they belong
 * to. They are different questions and must not be added together.
 */
function revenueBreakdown(
  sales: Array<Doc<"sales"> & SaleBalance>,
  payments: Doc<"salePayments">[],
) {
  const totals = new Map<Exclude<SaleChannel, "free">, number>(
    SALE_CHANNELS.map((channel) => [channel, 0]),
  );

  // Free sales are not revenue: stock left at no charge, so they total up
  // separately as "given away" and stay out of every money figure.
  const given = sales.filter((sale) => sale.channel === "free");
  const givenAway = {
    count: given.length,
    valueKobo: given.reduce((sum, sale) => sum + sale.totalKobo, 0),
  };

  for (const sale of sales) {
    if (sale.channel === "free") continue;
    totals.set(sale.channel, (totals.get(sale.channel) ?? 0) + sale.totalKobo);
  }

  const byChannel: RevenueChannelShare[] = SALE_CHANNELS.map((channel) => ({
    channel,
    totalKobo: totals.get(channel) ?? 0,
  }));

  // Only money rows count as collected. A write-off is not money, and a
  // reversal is money handed back, so it subtracts.
  const collectedKobo = payments.reduce((sum, row) => {
    if (row.kind === "payment") return sum + row.amountKobo;
    if (row.kind === "reversal") return sum - row.amountKobo;
    return sum;
  }, 0);

  // Write-offs are dated in the range like collected money, whichever sale
  // they sit on. They are not collected and not owed: debt given up on.
  const writtenOff = payments.reduce(
    (total, row) => {
      if (row.kind !== "writeOff") return total;
      return {
        count: total.count + 1,
        amountKobo: total.amountKobo + row.amountKobo,
      };
    },
    { count: 0, amountKobo: 0 },
  );

  return {
    byChannel,
    totalKobo: byChannel.reduce((sum, share) => sum + share.totalKobo, 0),
    collectedKobo,
    outstandingKobo: sales.reduce((sum, sale) => sum + sale.outstandingKobo, 0),
    salesCount: sales.length,
    givenAway,
    writtenOff,
  };
}

function topProducts(
  lines: Doc<"saleLines">[],
  productById: Map<string, Doc<"products">>,
  unitNameById: Map<string, string>,
  limit = 5,
): TopProduct[] {
  const grouped = new Map<string, { quantity: number; revenueKobo: number }>();

  for (const line of lines) {
    const row = grouped.get(line.productId) ?? {
      quantity: 0,
      revenueKobo: 0,
    };
    row.quantity += line.quantityInBase;
    row.revenueKobo += line.lineTotalKobo;
    grouped.set(line.productId, row);
  }

  return [...grouped.entries()]
    .map(([productId, row]) => {
      const product = productById.get(productId);
      return {
        productId,
        name: product?.name ?? "Unknown product",
        unitName: product
          ? (unitNameById.get(product.baseUnitId) ?? "unit")
          : "unit",
        quantity: row.quantity,
        revenueKobo: row.revenueKobo,
      };
    })
    .sort((a, b) => b.quantity - a.quantity || b.revenueKobo - a.revenueKobo)
    .slice(0, limit);
}

function stockSummary(
  levels: StockLevel[],
  productById: Map<string, Doc<"products">>,
) {
  const valueKobo = levels.reduce((sum, level) => {
    const product = productById.get(level.productId);
    return sum + Math.max(level.quantity, 0) * (product?.costPriceKobo ?? 0);
  }, 0);

  return {
    valueKobo,
    productCount: levels.length,
    lowCount: levels.filter((level) => level.status === "low").length,
    outCount: levels.filter((level) => level.status === "out").length,
  };
}

function spendSummary(
  purchases: PurchaseSummary[],
  startIso: string,
  endIso: string,
) {
  const rows = purchases.filter(
    (purchase) =>
      !purchase.voided &&
      purchase.occurredAt >= startIso &&
      purchase.occurredAt <= endIso,
  );
  const totalKobo = rows.reduce((sum, row) => sum + row.totalKobo, 0);
  const paidKobo = rows.reduce((sum, row) => sum + row.amountPaidKobo, 0);

  return {
    totalKobo,
    paidKobo,
    outstandingKobo: totalKobo - paidKobo,
    purchaseCount: rows.length,
  };
}

function movementSummary(
  purchaseLines: Doc<"purchaseLines">[],
  movements: Doc<"stockMovements">[],
  productById: Map<string, Doc<"products">>,
  unitNameById: Map<string, string>,
  liveSaleNotes: Set<string>,
) {
  const purchasedByProduct = new Map<string, number>();
  for (const line of purchaseLines) {
    purchasedByProduct.set(
      line.productId,
      (purchasedByProduct.get(line.productId) ?? 0) + line.quantityInBase,
    );
  }

  const usedByProduct = new Map<string, number>();
  let cogsKobo = 0;
  for (const movement of movements) {
    // Void reversals are usage rows that undo a restock, not real usage.
    if (movement.kind !== "usage" || movement.reversal) continue;
    // A voided sale keeps its original usage row, so only count the sales
    // that are still live in this period.
    if (movement.source === "sale" && !liveSaleNotes.has(movement.note ?? "")) {
      continue;
    }

    const used = -movement.quantityInBase;
    usedByProduct.set(
      movement.productId,
      (usedByProduct.get(movement.productId) ?? 0) + used,
    );

    // Ceiling: the schema keeps only the current weighted average cost, so
    // usage is costed at today's price, not the price on the movement date.
    const product = productById.get(movement.productId);
    cogsKobo += used * (product?.costPriceKobo ?? 0);
  }

  const productIds = new Set([
    ...purchasedByProduct.keys(),
    ...usedByProduct.keys(),
  ]);
  const rows: InventoryMovementRow[] = [...productIds]
    .map((productId) => {
      const product = productById.get(productId);
      const purchased = purchasedByProduct.get(productId) ?? 0;
      const used = usedByProduct.get(productId) ?? 0;
      return {
        productId,
        name: product?.name ?? "Unknown product",
        unitName: product
          ? (unitNameById.get(product.baseUnitId) ?? "unit")
          : "unit",
        purchased,
        used,
        sellThroughPercent:
          purchased > 0 ? Math.round((used / purchased) * 100) : null,
      };
    })
    .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));

  return { rows, cogsKobo };
}

// The component never sees ACL or identity: the host checks the privilege and
// passes the caller down only so rows can carry createdBy/updatedBy.
async function requireCallerId(
  ctx: QueryCtx | MutationCtx,
  privileges: string[] = [PRIVILEGE],
) {
  if (privileges.length === 1) {
    await requirePrivilege(ctx, privileges[0]);
  } else {
    await requireAny(ctx, privileges);
  }
  const id = await readId(ctx);
  if (!id) throw new ConvexError("Authentication required.");
  return id as string;
}

/**
 * One page out of an already filtered and sorted list. The cursor is the
 * offset of the next row, which keeps search/filtered lists pageable without
 * a per-case index. ponytail: scans the whole filtered set per page; add a
 * search index when a table outgrows a single collect.
 */
type PageCursor = { numItems: number; cursor: string | null };

function pageOf<T>(rows: T[], paginationOpts: PageCursor) {
  const from = Number.parseInt(paginationOpts.cursor ?? "0", 10) || 0;
  const page = rows.slice(from, from + paginationOpts.numItems);
  const next = from + page.length;
  return {
    page,
    isDone: next >= rows.length,
    continueCursor: String(next),
  };
}

export const listProducts = query({
  args: {
    paginationOpts: paginationOptsValidator,
    search: v.optional(v.string()),
    active: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    await requirePrivilege(ctx, PRIVILEGE);
    const products = (await ctx.runQuery(components.inventory.products.list, {
      search: args.search,
      includeArchived: true,
    })) as Doc<"products">[];

    const matches =
      args.active === undefined
        ? products
        : products.filter((product) => product.active === args.active);

    return pageOf(matches, args.paginationOpts);
  },
});

export const createProduct = mutation({
  args: {
    name: v.string(),
    sku: v.optional(v.string()),
    baseUnitId: v.string(),
    reorderLevel: v.optional(v.number()),
    costPriceKobo: v.optional(v.number()),
    sellPriceKobo: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const caller = await requireCallerId(ctx);
    return await ctx.runMutation(components.inventory.products.create, {
      ...args,
      callerId: caller,
    });
  },
});

export const updateProduct = mutation({
  args: {
    productId: v.string(),
    name: v.string(),
    sku: v.optional(v.string()),
    baseUnitId: v.string(),
    reorderLevel: v.number(),
    costPriceKobo: v.number(),
    sellPriceKobo: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const caller = await requireCallerId(ctx);
    await ctx.runMutation(components.inventory.products.update, {
      ...args,
      callerId: caller,
    });
  },
});

export const archiveProduct = mutation({
  args: { productId: v.string() },
  handler: async (ctx, { productId }) => {
    const caller = await requireCallerId(ctx);
    await ctx.runMutation(components.inventory.products.archive, {
      productId,
      callerId: caller,
    });
  },
});

export const restoreProduct = mutation({
  args: { productId: v.string() },
  handler: async (ctx, { productId }) => {
    const caller = await requireCallerId(ctx);
    await ctx.runMutation(components.inventory.products.restore, {
      productId,
      callerId: caller,
    });
  },
});

export const listUnits = query({
  args: { includeArchived: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    await requirePrivilege(ctx, PRIVILEGE);
    return (await ctx.runQuery(
      components.inventory.units.list,
      args,
    )) as Doc<"units">[];
  },
});

/** One page of the Units table, search and status applied server-side. */
export const listUnitsPage = query({
  args: {
    paginationOpts: paginationOptsValidator,
    search: v.optional(v.string()),
    active: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    await requirePrivilege(ctx, PRIVILEGE);
    const units = (await ctx.runQuery(components.inventory.units.list, {
      includeArchived: true,
    })) as Doc<"units">[];

    const term = args.search?.trim().toLowerCase();
    const matches = units
      .filter(
        (unit) => args.active === undefined || unit.active === args.active,
      )
      .filter(
        (unit) =>
          !term ||
          unit.name.toLowerCase().includes(term) ||
          (unit.abbreviation ?? "").toLowerCase().includes(term),
      );

    return pageOf(matches, args.paginationOpts);
  },
});

export const createUnit = mutation({
  args: { name: v.string(), abbreviation: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const caller = await requireCallerId(ctx);
    return await ctx.runMutation(components.inventory.units.create, {
      ...args,
      callerId: caller,
    });
  },
});

export const renameUnit = mutation({
  args: {
    unitId: v.string(),
    name: v.string(),
    abbreviation: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireCallerId(ctx);
    await ctx.runMutation(components.inventory.units.rename, args);
  },
});

export const archiveUnit = mutation({
  args: { unitId: v.string() },
  handler: async (ctx, { unitId }) => {
    await requireCallerId(ctx);
    await ctx.runMutation(components.inventory.units.archive, { unitId });
  },
});

export const seedUnits = mutation({
  args: { dryRun: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const dryRun = args.dryRun ?? true;

    const units = (await ctx.runQuery(components.inventory.units.list, {
      includeArchived: true,
    })) as Doc<"units">[];
    const known = new Set(units.map((unit) => unit.name.trim().toLowerCase()));
    const missing = DEFAULT_UNIT_NAMES.filter((name) => !known.has(name));

    if (dryRun) {
      return { dryRun, added: 0, missing };
    }

    const added = await ctx.runMutation(
      components.inventory.units.seedDefaultUnits,
      {},
    );

    return { dryRun, added, missing };
  },
});

export const stockLevels = query({
  args: { includeArchived: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    await requirePrivilege(ctx, PRIVILEGE);
    return (await ctx.runQuery(
      components.inventory.stockMovements.levels,
      args,
    )) as StockLevel[];
  },
});

export const recordMovement = mutation({
  args: {
    productId: v.string(),
    kind: v.union(
      v.literal("restock"),
      v.literal("usage"),
      v.literal("adjustment"),
    ),
    quantity: v.number(),
    occurredAt: v.optional(v.string()),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const caller = await requireCallerId(ctx);
    return await ctx.runMutation(components.inventory.stockMovements.record, {
      ...args,
      callerId: caller,
    });
  },
});

export const recordBulkAdjustment = mutation({
  args: {
    rows: v.array(
      v.object({
        productId: v.string(),
        quantity: v.optional(v.number()),
      }),
    ),
    note: v.optional(v.string()),
  },
  handler: async (ctx, { rows, note }) => {
    const caller = await requireCallerId(ctx);
    return await ctx.runMutation(
      components.inventory.stockMovements.recordBulkAdjustment,
      { rows, note, callerId: caller },
    );
  },
});

/**
 * Legacy rows carry the sale id only inside the note. Only sale-sourced usage
 * and void reversals are parsed, so a user-typed note cannot fake one.
 */
export function saleIdFromNote(movement: Doc<"stockMovements">) {
  const note = movement.note ?? "";
  if (movement.source === "sale") {
    return /^Sale ([a-z0-9]+)$/.exec(note)?.[1] ?? null;
  }
  if (movement.reversal) {
    return /^Void sale ([a-z0-9]+)$/.exec(note)?.[1] ?? null;
  }
  return null;
}

export const productMovements = query({
  args: { productId: v.string(), limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    await requirePrivilege(ctx, PRIVILEGE);
    const movements = (await ctx.runQuery(
      components.inventory.stockMovements.history,
      args,
    )) as Doc<"stockMovements">[];

    const saleIds = [
      ...new Set(
        movements
          .map((movement) => movement.saleId ?? saleIdFromNote(movement))
          .filter((saleId): saleId is string => saleId !== null),
      ),
    ];
    // One lookup per distinct sale, not one per movement row.
    const customerBySale = new Map(
      await Promise.all(
        saleIds.map(async (saleId) => {
          const detail = (await ctx.runQuery(components.inventory.sales.get, {
            saleId,
          })) as { sale: Doc<"sales"> } | null;
          const customerId = detail?.sale.customerId;
          return [
            saleId,
            customerId ? await profileName(ctx, customerId) : null,
          ] as const;
        }),
      ),
    );

    return await Promise.all(
      movements.map(async (movement): Promise<ProductMovement> => {
        const recorder = await ctx.db
          .query("profile")
          .withIndex("by_user_id", (q) => q.eq("id", movement.createdBy))
          .first();

        const linkedSaleId = movement.saleId ?? saleIdFromNote(movement);
        return {
          ...movement,
          recordedBy: recorder
            ? `${recorder.firstName} ${recorder.lastName}`.trim()
            : movement.createdBy,
          linkedSaleId: linkedSaleId ?? null,
          saleCustomerName: linkedSaleId
            ? (customerBySale.get(linkedSaleId) ?? null)
            : null,
        };
      }),
    );
  },
});

// ---------------------------------------------------------------------------
// Suppliers
// ---------------------------------------------------------------------------

export const listSuppliers = query({
  args: {
    paginationOpts: paginationOptsValidator,
    search: v.optional(v.string()),
    active: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    await requirePrivilege(ctx, PRIVILEGE);
    const suppliers = (await ctx.runQuery(components.inventory.suppliers.list, {
      search: args.search,
      includeArchived: true,
    })) as Supplier[];

    const matches =
      args.active === undefined
        ? suppliers
        : suppliers.filter((supplier) => supplier.active === args.active);

    return pageOf(matches, args.paginationOpts);
  },
});

export const createSupplier = mutation({
  args: {
    name: v.string(),
    phone: v.optional(v.string()),
    contactName: v.optional(v.string()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const caller = await requireCallerId(ctx);
    return await ctx.runMutation(components.inventory.suppliers.create, {
      ...args,
      callerId: caller,
    });
  },
});

export const updateSupplier = mutation({
  args: {
    supplierId: v.string(),
    name: v.string(),
    phone: v.optional(v.string()),
    contactName: v.optional(v.string()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireCallerId(ctx);
    await ctx.runMutation(components.inventory.suppliers.update, args);
  },
});

export const archiveSupplier = mutation({
  args: { supplierId: v.string() },
  handler: async (ctx, { supplierId }) => {
    await requireCallerId(ctx);
    await ctx.runMutation(components.inventory.suppliers.archive, {
      supplierId,
    });
  },
});

// ---------------------------------------------------------------------------
// Product units
// ---------------------------------------------------------------------------

export const setProductUnit = mutation({
  args: {
    productId: v.string(),
    unitId: v.string(),
    factorToBase: v.number(),
  },
  handler: async (ctx, args) => {
    await requireCallerId(ctx);
    return await ctx.runMutation(
      components.inventory.productUnits.upsert,
      args,
    );
  },
});

// ---------------------------------------------------------------------------
// Purchases
// ---------------------------------------------------------------------------

function unitMapper(
  units: Doc<"units">[],
  alternates: Doc<"productUnits">[],
): (product: Doc<"products">) => PurchaseFormUnit[] {
  const unitById = new Map(units.map((unit) => [unit._id, unit]));
  const alternatesByProduct = new Map<string, Doc<"productUnits">[]>();
  for (const row of alternates) {
    const group = alternatesByProduct.get(row.productId) ?? [];
    group.push(row);
    alternatesByProduct.set(row.productId, group);
  }

  const toUnit = (
    unitId: string,
    factorToBase: number,
  ): PurchaseFormUnit | null => {
    const unit = unitById.get(unitId as Doc<"units">["_id"]);
    if (!unit) return null;
    return {
      unitId: unit._id,
      name: unit.name,
      abbreviation: unit.abbreviation,
      factorToBase,
    };
  };

  return (product) => {
    const base = toUnit(product.baseUnitId, 1);
    const extra = (alternatesByProduct.get(product._id) ?? [])
      .map((row) => toUnit(row.unitId, row.factorToBase))
      .filter((unit): unit is PurchaseFormUnit => unit !== null);

    return base ? [base, ...extra] : extra;
  };
}

export const purchaseFormData = query({
  args: {},
  handler: async (ctx): Promise<PurchaseFormData> => {
    await requirePrivilege(ctx, PRIVILEGE);

    const [products, units, suppliers, alternates] = await Promise.all([
      ctx.runQuery(components.inventory.products.list, {}),
      ctx.runQuery(components.inventory.units.list, {}),
      ctx.runQuery(components.inventory.suppliers.list, {}),
      ctx.runQuery(components.inventory.productUnits.listAll, {}),
    ]);

    const unitsFor = unitMapper(
      units as Doc<"units">[],
      alternates as Doc<"productUnits">[],
    );

    return {
      products: (products as Doc<"products">[]).map((product) => ({
        productId: product._id,
        name: product.name,
        sku: product.sku,
        costPriceKobo: product.costPriceKobo,
        baseUnitId: product.baseUnitId,
        units: unitsFor(product),
      })),
      suppliers: suppliers as Supplier[],
    };
  },
});

export const createPurchase = mutation({
  args: {
    supplierId: v.optional(v.string()),
    occurredAt: v.optional(v.string()),
    amountPaidKobo: v.optional(v.number()),
    freightKobo: v.optional(v.number()),
    discountKobo: v.optional(v.number()),
    note: v.optional(v.string()),
    lines: v.array(
      v.object({
        productId: v.string(),
        unitId: v.string(),
        quantity: v.number(),
        unitCostKobo: v.number(),
      }),
    ),
  },
  handler: async (ctx, args) => {
    const caller = await requireCallerId(ctx);
    return await ctx.runMutation(components.inventory.purchases.create, {
      ...args,
      callerId: caller,
    });
  },
});

export const voidPurchase = mutation({
  args: { purchaseId: v.string() },
  handler: async (ctx, { purchaseId }) => {
    const caller = await requireCallerId(ctx);
    await ctx.runMutation(components.inventory.purchases.voidPurchase, {
      purchaseId,
      callerId: caller,
    });
  },
});

export const listPurchases = query({
  args: {},
  handler: async (ctx) => {
    await requirePrivilege(ctx, PRIVILEGE);
    return (await ctx.runQuery(
      components.inventory.purchases.list,
      {},
    )) as PurchaseSummary[];
  },
});

export const purchaseDetail = query({
  args: { purchaseId: v.string() },
  handler: async (ctx, args) => {
    await requirePrivilege(ctx, PRIVILEGE);
    return (await ctx.runQuery(
      components.inventory.purchases.get,
      args,
    )) as PurchaseDetail | null;
  },
});

// ---------------------------------------------------------------------------
// Sales
// ---------------------------------------------------------------------------

async function customerExists(ctx: QueryCtx, customerId: string) {
  const profile = await ctx.db
    .query("profile")
    .withIndex("by_user_id", (q) => q.eq("id", customerId))
    .first();
  return profile !== null;
}

async function profileName(ctx: QueryCtx, profileId: string) {
  const profile = await ctx.db
    .query("profile")
    .withIndex("by_user_id", (q) => q.eq("id", profileId))
    .first();
  return profile
    ? `${profile.firstName} ${profile.lastName}`.trim()
    : profileId;
}

async function customerName(ctx: QueryCtx, customerId: string | undefined) {
  if (!customerId) return null;
  return await profileName(ctx, customerId);
}

/** One profile lookup per distinct id, not one per row. */
async function profileNames(ctx: QueryCtx, ids: Array<string | undefined>) {
  const distinct = [...new Set(ids.filter((id): id is string => !!id))];
  const entries = await Promise.all(
    distinct.map(async (id) => [id, await profileName(ctx, id)] as const),
  );
  return new Map(entries);
}

async function customerNames(
  ctx: QueryCtx,
  sales: Array<{ customerId?: string }>,
) {
  return await profileNames(
    ctx,
    sales.map((sale) => sale.customerId),
  );
}

/** Customer display names, or null where the profile no longer exists. */
async function customerNamesOrMissing(
  ctx: QueryCtx,
  customerIds: Array<string | undefined>,
) {
  const distinct = [...new Set(customerIds.filter((id): id is string => !!id))];
  const entries = await Promise.all(
    distinct.map(async (id) => {
      const profile = await ctx.db
        .query("profile")
        .withIndex("by_user_id", (q) => q.eq("id", id))
        .first();
      return [
        id,
        profile ? `${profile.firstName} ${profile.lastName}`.trim() : null,
      ] as const;
    }),
  );
  return new Map(entries);
}

type SaleRow = Doc<"sales"> &
  SaleBalance & {
    lineCount: number;
    items: SaleItem[];
  };

/** The component's list rows carry the derived money view with each sale. */
async function salesWithBalance(ctx: QueryCtx) {
  const rows = (await ctx.runQuery(
    components.inventory.sales.list,
    {},
  )) as Array<
    Doc<"sales"> & {
      balance: SaleBalance;
      lineCount: number;
      items: SaleItem[];
    }
  >;

  return rows.map(({ balance, ...sale }): SaleRow => ({ ...sale, ...balance }));
}

/** A sale still owes money: not voided and something left unpaid. */
function owesMoney(sale: SaleRow) {
  return !sale.voided && sale.outstandingKobo > 0;
}

export const saleFormData = query({
  args: {},
  handler: async (ctx): Promise<SaleFormData> => {
    await requireAny(ctx, SELL_OR_MANAGE);

    const [productDocs, unitDocs, alternates, levels] = await Promise.all([
      ctx.runQuery(components.inventory.products.list, {}) as Promise<
        Doc<"products">[]
      >,
      ctx.runQuery(components.inventory.units.list, {}) as Promise<
        Doc<"units">[]
      >,
      ctx.runQuery(components.inventory.productUnits.listAll, {}) as Promise<
        Doc<"productUnits">[]
      >,
      ctx.runQuery(components.inventory.stockMovements.levels, {}) as Promise<
        StockLevel[]
      >,
    ]);

    const unitsFor = unitMapper(unitDocs, alternates);
    const stockQtyByProduct = new Map(
      levels.map((level) => [level.productId, level.quantity]),
    );

    return {
      products: productDocs
        // The till only sells what is on the shelf at a set price; the
        // stock screen still shows the rest.
        .filter(
          (product) =>
            product.sellPriceKobo !== undefined &&
            (stockQtyByProduct.get(product._id) ?? 0) > 0,
        )
        .map((product) => ({
          productId: product._id,
          name: product.name,
          sku: product.sku,
          sellPriceKobo: product.sellPriceKobo,
          baseUnitId: product.baseUnitId,
          stockQty: stockQtyByProduct.get(product._id) ?? 0,
          units: unitsFor(product),
        })),
    };
  },
});

export const recordSale = mutation({
  args: {
    channel: saleChannelValidator,
    customerId: v.optional(v.string()),
    /** ISO date the credit is due. */
    dueDate: v.optional(v.string()),
    /** Money taken at the till; defaults to the full total, or 0 for credit. */
    amountPaidKobo: v.optional(v.number()),
    note: v.optional(v.string()),
    lines: v.array(
      v.object({
        productId: v.string(),
        unitId: v.string(),
        quantity: v.number(),
        unitPriceKobo: v.number(),
      }),
    ),
  },
  handler: async (ctx, args) => {
    const caller = await requireCallerId(ctx, SELL_OR_MANAGE);

    const customerId = args.customerId?.trim() || undefined;
    if ((args.channel === "credit" || args.channel === "free") && !customerId) {
      throw new ConvexError("Free and credit sales need a named customer.");
    }
    if (customerId && !(await customerExists(ctx, customerId))) {
      throw new ConvexError("Customer not found.");
    }

    const saleId = await ctx.runMutation(components.inventory.sales.create, {
      ...args,
      customerId,
      callerId: caller,
    });

    if (args.channel === "free") {
      await notifyFreeSale(ctx, { saleId, callerId: caller });
    }

    return saleId;
  },
});

// Correcting a sale is an everyday till act: sell users may void, reverse a
// payment or reassign the customer within 3 hours of the sale. Past the
// window only managers can. The receipt is what's adjusted, so the window
// runs from sale.occurredAt, not a payment's paidAt. Write-off stays
// manage-only — forgiving debt is a manager's decision.
async function requireSaleAdjustable(
  ctx: MutationCtx,
  caller: string,
  saleId: string,
) {
  const { valid } = await ctx.runQuery(
    components.wigxel_acl.identities.hasPrivilege,
    { identity: caller, privilege: PRIVILEGE },
  );
  if (valid) return;

  const detail = (await ctx.runQuery(components.inventory.sales.get, {
    saleId,
  })) as { sale: Doc<"sales"> } | null;
  if (!detail) throw new ConvexError("Sale not found.");

  if (differenceInHours(Date.now(), detail.sale.occurredAt) >= 3) {
    throw new ConvexError(
      "Sale is older than 3 hours. Ask an inventory manager to adjust it.",
    );
  }
}

export const voidSale = mutation({
  args: { saleId: v.string() },
  handler: async (ctx, { saleId }) => {
    const caller = await requireCallerId(ctx, SELL_OR_MANAGE);
    await requireSaleAdjustable(ctx, caller, saleId);
    await ctx.runMutation(components.inventory.sales.voidSale, {
      saleId,
      callerId: caller,
    });
  },
});

export const setSaleCustomer = mutation({
  args: { saleId: v.string(), customerId: v.optional(v.string()) },
  handler: async (ctx, { saleId, customerId }) => {
    const caller = await requireCallerId(ctx, SELL_OR_MANAGE);
    await requireSaleAdjustable(ctx, caller, saleId);

    const trimmed = customerId?.trim() || undefined;
    if (trimmed && !(await customerExists(ctx, trimmed))) {
      throw new ConvexError("Customer not found.");
    }

    await ctx.runMutation(components.inventory.sales.setSaleCustomer, {
      saleId,
      customerId: trimmed,
    });
  },
});

/** A day filter sent by the client becomes precise ISO bounds in Lagos time. */
function dayToIso(value: string | undefined, bound: "from" | "to") {
  if (value === undefined) return undefined;
  const day = parseDay(value, bound === "from" ? "Start" : "End");
  const ms = bound === "from" ? dayBounds(day).fromMs : dayBounds(day).toMs;
  return new Date(ms).toISOString();
}

/** The component's sale rows carry the derived money view under `balance`. */
type ComponentSaleRow = Doc<"sales"> & {
  balance: SaleBalance;
  lineCount: number;
  items: SaleItem[];
};

function withCustomerName(
  nameById: Map<string, string>,
): (sale: ComponentSaleRow) => SaleSummary {
  return ({ balance, ...sale }) => ({
    ...sale,
    ...balance,
    customerName: sale.customerId
      ? (nameById.get(sale.customerId) ?? null)
      : null,
  });
}

export const listSales = query({
  args: {
    paginationOpts: paginationOptsValidator,
    start: v.optional(v.string()),
    end: v.optional(v.string()),
    search: v.optional(v.string()),
    channel: v.optional(saleChannelValidator),
    status: v.optional(
      v.union(
        v.literal("paid"),
        v.literal("part_paid"),
        v.literal("unpaid"),
        v.literal("written_off"),
        v.literal("voided"),
        v.literal("free"),
      ),
    ),
  },
  handler: async (ctx, args) => {
    await requireAny(ctx, SELL_OR_MANAGE);

    const start = dayToIso(args.start, "from");
    const end = dayToIso(args.end, "to");
    const term = args.search?.trim().toLowerCase();

    // Search and status are both derived or resolved data, so neither can
    // ride the index: scan the bounded range and page the matches in memory.
    // ponytail: full in-bounds collect per filtered load; a searchIndex on
    // sales (with a denormalised text field + backfill) when the shop's
    // history gets big enough to feel it.
    if (term || args.status) {
      const rows = (await ctx.runQuery(components.inventory.sales.list, {
        start,
        end,
        channel: args.channel,
      })) as ComponentSaleRow[];

      const nameById = await customerNames(ctx, rows);
      const matches = rows.filter(
        (sale) =>
          (args.status === undefined || sale.balance.status === args.status) &&
          (term === undefined ||
            (sale.customerId ? (nameById.get(sale.customerId) ?? "") : "")
              .toLowerCase()
              .includes(term) ||
            sale.items.some((item) => item.name.toLowerCase().includes(term)) ||
            (sale.note ?? "").toLowerCase().includes(term)),
      );

      const from = Number.parseInt(args.paginationOpts.cursor ?? "0", 10) || 0;
      const page = matches.slice(from, from + args.paginationOpts.numItems);
      const next = from + page.length;

      return {
        page: page.map(withCustomerName(nameById)),
        isDone: next >= matches.length,
        continueCursor: String(next),
      };
    }

    const result = (await ctx.runQuery(components.inventory.sales.listPage, {
      paginationOpts: args.paginationOpts,
      start,
      end,
      channel: args.channel,
    })) as {
      page: ComponentSaleRow[];
      isDone: boolean;
      continueCursor: string;
    };

    const nameById = await customerNames(ctx, result.page);
    return { ...result, page: result.page.map(withCustomerName(nameById)) };
  },
});

export const saleDetail = query({
  args: { saleId: v.string() },
  handler: async (ctx, args): Promise<SaleDetail | null> => {
    await requireAny(ctx, SELL_OR_MANAGE);

    const detail = (await ctx.runQuery(
      components.inventory.sales.get,
      args,
    )) as {
      sale: Doc<"sales">;
      lines: SaleLine[];
      payments: Doc<"salePayments">[];
      balance: SaleBalance;
    } | null;

    if (!detail) return null;

    const takerById = await profileNames(
      ctx,
      detail.payments.map((payment) => payment.createdBy),
    );

    return {
      ...detail,
      ...detail.balance,
      customerName: await customerName(ctx, detail.sale.customerId),
      createdByName: await profileName(ctx, detail.sale.createdBy),
      payments: detail.payments.map((payment) => ({
        ...payment,
        recordedByName: takerById.get(payment.createdBy) ?? payment.createdBy,
      })),
    };
  },
});

// A seller can take money and look at what is owed. Undoing a mistake or
// giving up on a balance is a manager's decision.
export const recordSalePayment = mutation({
  args: {
    saleId: v.string(),
    amountKobo: v.number(),
    paidAt: v.optional(v.string()),
    channel: paymentChannelValidator,
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const caller = await requireCallerId(ctx, SELL_OR_MANAGE);
    return await ctx.runMutation(
      components.inventory.salePayments.recordPayment,
      { ...args, callerId: caller },
    );
  },
});

export const reverseSalePayment = mutation({
  args: { paymentId: v.string(), note: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const caller = await requireCallerId(ctx, SELL_OR_MANAGE);

    // The window follows the sale, not the payment's paidAt.
    const payment = (await ctx.runQuery(components.inventory.salePayments.get, {
      paymentId: args.paymentId,
    })) as Doc<"salePayments"> | null;
    if (!payment) throw new ConvexError("Payment not found.");
    await requireSaleAdjustable(ctx, caller, payment.saleId);

    return await ctx.runMutation(
      components.inventory.salePayments.reversePayment,
      { ...args, callerId: caller },
    );
  },
});

export const writeOffSale = mutation({
  args: {
    saleId: v.string(),
    amountKobo: v.number(),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const caller = await requireCallerId(ctx);
    return await ctx.runMutation(components.inventory.salePayments.writeOff, {
      ...args,
      callerId: caller,
    });
  },
});

// ---------------------------------------------------------------------------
// Cash withdrawals
// ---------------------------------------------------------------------------

// Taking money out of the drawer is an everyday till act, so sellers may
// record it; undoing a recorded withdrawal is a manager's decision.
export const recordCashWithdrawal = mutation({
  args: {
    amountKobo: v.number(),
    withdrawnAt: v.optional(v.string()),
    note: v.string(),
  },
  handler: async (ctx, args) => {
    const caller = await requireCallerId(ctx, SELL_OR_MANAGE);
    if (!args.note.trim()) throw new ConvexError("A note is required.");
    const withdrawalId = await ctx.runMutation(
      components.inventory.cashWithdrawals.recordWithdrawal,
      { ...args, callerId: caller },
    );
    await notifyCashWithdrawal(ctx, { withdrawalId, callerId: caller });
    return withdrawalId;
  },
});

export const reverseCashWithdrawal = mutation({
  args: { withdrawalId: v.string(), note: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const caller = await requireCallerId(ctx);
    const reversalId = await ctx.runMutation(
      components.inventory.cashWithdrawals.reverseWithdrawal,
      { ...args, callerId: caller },
    );
    await notifyCashWithdrawal(ctx, {
      withdrawalId: reversalId,
      callerId: caller,
    });
    return reversalId;
  },
});

/**
 * Tell every admin about a cash drawer event, minus the person who did it.
 * Runs inline but only queues (send never blocks on a network call), and a
 * failing fan-out must not fail a withdrawal that already hit the ledger.
 */
type CashWithdrawalEvent = { withdrawalId: string; callerId: string };

async function notifyCashWithdrawal(
  ctx: MutationCtx,
  args: CashWithdrawalEvent,
) {
  try {
    const row = (await ctx.runQuery(
      components.inventory.cashWithdrawals.getById,
      // The component returns its row as `any`; this is its shape.
      { id: args.withdrawalId },
    )) as { amountKobo: number; kind: "withdrawal" | "reversal" } | null;
    if (!row) return;

    const recipients = await ctx.runQuery(
      internal.notifications.recipientsByRole,
      { roleName: "admin" },
    );
    const callerKey = `user:${args.callerId}`;
    const amount = formatKobo(row.amountKobo);
    const name = await profileName(ctx, args.callerId);
    const [title, body] =
      row.kind === "reversal"
        ? ["Withdrawal reversed", `${name} put ${amount} back in the drawer.`]
        : ["Cash withdrawal", `${name} took ${amount} from the drawer.`];

    for (const recipientKey of recipients) {
      if (recipientKey === callerKey) continue;
      try {
        await ctx.runMutation(internal.notifications.send, {
          recipientKey,
          channels: ["inapp", "push"],
          title,
          body,
          url: "/admin/inventory/cash",
          // Dedupe is global by key, so the key must be per recipient —
          // otherwise only the first admin in the fan-out hears about it.
          dedupeKey: `${args.withdrawalId}:${recipientKey}`,
          severity: "info",
        });
      } catch (error) {
        // One bad recipient must not swallow the rest of the fan-out.
        console.error("cash withdrawal alert failed", recipientKey, error);
      }
    }
  } catch (error) {
    // The ledger row is already written; the alert is best-effort.
    console.error("cash withdrawal fan-out failed", error);
  }
}

/**
 * Tell every holder of inventory:manage that stock left the shop for free.
 * Runs inline but only queues, and a failing fan-out must not fail a sale
 * whose stock has already moved.
 */
type FreeSaleEvent = { saleId: string; callerId: string };

async function notifyFreeSale(ctx: MutationCtx, args: FreeSaleEvent) {
  try {
    const detail = (await ctx.runQuery(components.inventory.sales.get, {
      saleId: args.saleId,
    })) as {
      sale: { totalKobo: number; customerId?: string };
      lines: Array<{ productName: string; quantity: number }>;
    } | null;
    if (!detail) return;

    const recipients = await ctx.runQuery(
      internal.notifications.alertRecipientKeys,
      { privilege: PRIVILEGE },
    );
    const name = await profileName(ctx, args.callerId);
    const customer = await customerName(ctx, detail.sale.customerId);
    const items = detail.lines
      .map((line) => `${line.quantity} ${line.productName}`)
      .join(", ");

    for (const recipientKey of recipients) {
      try {
        await ctx.runMutation(internal.notifications.send, {
          recipientKey,
          channels: ["inapp", "push"],
          title: "Free sale",
          body: `${name} gave ${items} (worth ${formatKobo(detail.sale.totalKobo)}) to ${customer ?? "a customer"}.`,
          url: "/admin/inventory/sales",
          dedupeKey: `${args.saleId}:${recipientKey}`,
          severity: "info",
        });
      } catch (error) {
        console.error("free sale alert failed", recipientKey, error);
      }
    }
  } catch (error) {
    // The sale is already recorded; the alert is best-effort.
    console.error("free sale fan-out failed", error);
  }
}

/** Header figures and the daily chart for the Cash tab. */
export const cashOverview = query({
  args: { start: v.string(), end: v.string() },
  handler: async (ctx, args): Promise<CashOverview> => {
    await requireAny(ctx, SELL_OR_MANAGE);

    // dayToIso returns string | undefined only when its input is; both are
    // required strings here.
    const start = dayToIso(args.start, "from") as string;
    const end = dayToIso(args.end, "to") as string;
    return (await ctx.runQuery(components.inventory.cashWithdrawals.summary, {
      start,
      end,
    })) as CashOverview;
  },
});

/** One page of the withdrawal history, newest first, with names attached. */
export const listCashWithdrawals = query({
  args: {
    paginationOpts: paginationOptsValidator,
    start: v.optional(v.string()),
    end: v.optional(v.string()),
    search: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAny(ctx, SELL_OR_MANAGE);

    const start = dayToIso(args.start, "from");
    const end = dayToIso(args.end, "to");

    const result = (await ctx.runQuery(
      components.inventory.cashWithdrawals.listPage,
      { paginationOpts: args.paginationOpts, start, end, search: args.search },
    )) as {
      page: Doc<"cashWithdrawals">[];
      reversedIds: string[];
      isDone: boolean;
      continueCursor: string;
    };

    const nameById = await profileNames(
      ctx,
      result.page.map((row) => row.createdBy),
    );

    return {
      ...result,
      page: result.page.map(
        (row): CashWithdrawalRow => ({
          ...row,
          reversed:
            result.reversedIds.includes(row._id) || row.kind === "reversal",
          recordedByName: nameById.get(row.createdBy) ?? row.createdBy,
        }),
      ),
    };
  },
});

/** Whole days one day-precision date sits past another. */
function daysLate(dueDate: string, today: string) {
  return Math.round((Date.parse(today) - Date.parse(dueDate)) / 86_400_000);
}

/** Every customer who still owes money, oldest debt first. */
export const receivables = query({
  args: { today: v.string() },
  handler: async (ctx, args): Promise<Receivable[]> => {
    await requireAny(ctx, SELL_OR_MANAGE);
    const today = parseDay(args.today, "Today");

    const sales = (await salesWithBalance(ctx)).filter(owesMoney);
    const nameById = await customerNamesOrMissing(
      ctx,
      sales.map((sale) => sale.customerId),
    );
    const byCustomer = new Map<string, Receivable>();

    for (const sale of sales) {
      const customerId = sale.customerId;
      if (!customerId) continue;
      const row = byCustomer.get(customerId) ?? {
        customerId,
        customerName: nameById.get(customerId) ?? null,
        totalOwedKobo: 0,
        oldestUnpaidAt: sale.occurredAt,
        overdueKobo: 0,
        oldestOverdueDueDate: null,
        daysOverdue: null,
      };
      row.totalOwedKobo += sale.outstandingKobo;
      if (sale.occurredAt < row.oldestUnpaidAt) {
        row.oldestUnpaidAt = sale.occurredAt;
      }
      // Overdue means the promised date has passed with money still on it.
      if (sale.dueDate && sale.dueDate < today) {
        row.overdueKobo += sale.outstandingKobo;
        if (
          row.oldestOverdueDueDate === null ||
          sale.dueDate < row.oldestOverdueDueDate
        ) {
          row.oldestOverdueDueDate = sale.dueDate;
          row.daysOverdue = daysLate(sale.dueDate, today);
        }
      }
      byCustomer.set(customerId, row);
    }

    return [...byCustomer.values()].sort((a, b) =>
      a.oldestUnpaidAt.localeCompare(b.oldestUnpaidAt),
    );
  },
});

/** The unpaid sales of one customer, oldest first, with each sale's money rows. */
export const customerDebt = query({
  args: { customerId: v.string() },
  handler: async (
    ctx,
    { customerId },
  ): Promise<(SaleSummary & { payments: SalePaymentRow[] })[]> => {
    await requireAny(ctx, SELL_OR_MANAGE);

    const sales = (await salesWithBalance(ctx))
      .filter((sale) => sale.customerId === customerId && owesMoney(sale))
      .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
    const [nameById, ledgers] = await Promise.all([
      customerNames(ctx, sales),
      Promise.all(
        sales.map(
          (sale) =>
            ctx.runQuery(components.inventory.salePayments.forSale, {
              saleId: sale._id,
            }) as Promise<Doc<"salePayments">[]>,
        ),
      ),
    ]);
    const takerById = await profileNames(
      ctx,
      ledgers.flat().map((row) => row.createdBy),
    );

    return sales.map((sale, index) => ({
      ...sale,
      customerName: nameById.get(customerId) ?? null,
      payments: ledgers[index].map((row) => ({
        ...row,
        recordedByName: takerById.get(row.createdBy) ?? row.createdBy,
      })),
    }));
  },
});

/** One number for the till: what this customer still owes. */
export const customerBalance = query({
  args: { customerId: v.string() },
  handler: async (ctx, { customerId }): Promise<number> => {
    await requireAny(ctx, SELL_OR_MANAGE);

    return (await salesWithBalance(ctx))
      .filter((sale) => sale.customerId === customerId && owesMoney(sale))
      .reduce((sum, sale) => sum + sale.outstandingKobo, 0);
  },
});

export type RecentSaleCustomer = {
  customerId: string;
  firstName: string;
  lastName: string;
};

/** The few customers the till sold to last, so the common sale is one tap. */
export const recentSaleCustomers = query({
  args: {},
  handler: async (ctx): Promise<RecentSaleCustomer[]> => {
    await requireAny(ctx, SELL_OR_MANAGE);

    const customerIds = (await ctx.runQuery(
      components.inventory.sales.recentCustomerIds,
      { limit: 5 },
    )) as string[];

    const profiles = await Promise.all(
      customerIds.map((customerId) =>
        ctx.db
          .query("profile")
          .withIndex("by_user_id", (q) => q.eq("id", customerId))
          .first(),
      ),
    );

    return profiles.flatMap((profile) =>
      profile
        ? [
            {
              customerId: profile.id,
              firstName: profile.firstName,
              lastName: profile.lastName,
            },
          ]
        : [],
    );
  },
});

// ---------------------------------------------------------------------------
// Metrics
// ---------------------------------------------------------------------------

/**
 * Picture of the shop for a date range. Revenue comes from recorded sales and
 * cost of goods from the usage movements those sales wrote; there is no other
 * source of money in this module.
 */
export const metrics = query({
  args: { start: v.string(), end: v.string() },
  handler: async (ctx, args): Promise<InventoryMetrics> => {
    await requirePrivilege(ctx, PRIVILEGE);
    const start = parseDay(args.start, "Start");
    const end = parseDay(args.end, "End");
    if (end < start) throw new ConvexError("End must be on or after start.");

    const startIso = new Date(dayBounds(start).fromMs).toISOString();
    const endIso = new Date(dayBounds(end).toMs).toISOString();

    const [
      levels,
      products,
      units,
      purchases,
      purchaseLines,
      movements,
      allSales,
      saleLines,
      payments,
    ] = await Promise.all([
      ctx.runQuery(components.inventory.stockMovements.levels, {}) as Promise<
        StockLevel[]
      >,
      ctx.runQuery(components.inventory.products.list, {
        includeArchived: true,
      }) as Promise<Doc<"products">[]>,
      ctx.runQuery(components.inventory.units.list, {
        includeArchived: true,
      }) as Promise<Doc<"units">[]>,
      ctx.runQuery(components.inventory.purchases.list, {}) as Promise<
        PurchaseSummary[]
      >,
      ctx.runQuery(components.inventory.purchases.linesInRange, {
        start: startIso,
        end: endIso,
      }) as Promise<Doc<"purchaseLines">[]>,
      ctx.runQuery(components.inventory.stockMovements.range, {
        start: startIso,
        end: endIso,
      }) as Promise<Doc<"stockMovements">[]>,
      salesWithBalance(ctx),
      ctx.runQuery(components.inventory.sales.linesInRange, {
        start: startIso,
        end: endIso,
      }) as Promise<Doc<"saleLines">[]>,
      ctx.runQuery(components.inventory.salePayments.range, {
        start: startIso,
        end: endIso,
      }) as Promise<Doc<"salePayments">[]>,
    ]);

    const sales = allSales.filter(
      (sale) =>
        !sale.voided &&
        sale.occurredAt >= startIso &&
        sale.occurredAt <= endIso,
    );

    // Gifts are not sold: their lines stay out of top products so the
    // table's revenue column cannot contradict booked revenue above.
    const freeSaleIds = new Set(
      allSales
        .filter((sale) => sale.channel === "free")
        .map((sale) => sale._id),
    );
    const soldLines = saleLines.filter((line) => !freeSaleIds.has(line.saleId));

    const productById = new Map<string, Doc<"products">>(
      products.map((product) => [product._id, product]),
    );
    const unitNameById = new Map<string, string>(
      units.map((unit) => [unit._id, unit.name]),
    );

    const stock = stockSummary(levels, productById);
    const spend = spendSummary(purchases, startIso, endIso);
    const revenue = revenueBreakdown(sales, payments);
    const movement = movementSummary(
      purchaseLines,
      movements,
      productById,
      unitNameById,
      new Set(sales.map((sale) => `Sale ${sale._id}`)),
    );

    const revenueKobo = revenue.totalKobo;
    const grossMarginKobo = revenueKobo - movement.cogsKobo;

    return {
      range: { start, end },
      stock,
      spend,
      revenue,
      topProducts: topProducts(soldLines, productById, unitNameById),
      margin: {
        cogsKobo: movement.cogsKobo,
        grossMarginKobo,
        grossMarginPercent:
          revenueKobo > 0
            ? Math.round((grossMarginKobo / revenueKobo) * 1000) / 10
            : null,
      },
      movement: movement.rows,
    };
  },
});
