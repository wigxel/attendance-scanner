import { v } from "convex/values";
import { internalMutation, mutation } from "./_generated/server";

export const seedRoles = mutation({
  args: {},
  handler: async (ctx) => {
    const existing = await ctx.db.query("roles").first();

    if (existing) {
      return { success: false, error: "Roles have already been seeded." };
    }

    const roleId = await ctx.db.insert("roles", {
      name: "admin",
      description: "Full system access",
      privileges: [
        "user:assign:role",
        "user:create",
        "user:read",
        "user:update",
        "user:delete",
        "attendance:read",
        "attendance:checkin",
        "attendance:checkout",
        "settings:read",
        "settings:update",
        "reports:read",
        "audit:read",
        "notification:read",
        "notification:send",
        "booking:read",
        "booking:create",
        "booking:update",
        "booking:delete",
        "plans:manage",
        "feedback:update",
        "feedback:delete",
        "inventory:manage",
        "inventory:sell",
        "events:manage",
        "events:review",
        "events:notify",
        "events:view",
      ],
    });

    return { success: true, data: { roleId } };
  },
});

const permissions = [
  {
    name: "user:create",
    description: "Create new user accounts",
    category: "Users",
  },
  {
    name: "user:read",
    description: "View user accounts",
    category: "Users",
  },
  {
    name: "user:update",
    description: "Edit user accounts",
    category: "Users",
  },
  {
    name: "user:delete",
    description: "Delete user accounts",
    category: "Users",
  },
  {
    name: "user:assign:role",
    description: "Assign roles to users",
    category: "Users",
  },
  {
    name: "attendance:read",
    description: "View attendance records",
    category: "Attendance",
  },
  {
    name: "attendance:checkin",
    description: "Check in members",
    category: "Attendance",
  },
  {
    name: "attendance:checkout",
    description: "Check out members",
    category: "Attendance",
  },
  {
    name: "settings:read",
    description: "View system settings",
    category: "Settings",
  },
  {
    name: "settings:update",
    description: "Update system settings",
    category: "Settings",
  },
  {
    name: "reports:read",
    description: "View reports",
    category: "Reports",
  },
  { name: "audit:read", description: "View audit logs", category: "Audit" },
  {
    name: "notification:read",
    description: "View notifications",
    category: "Notifications",
  },
  {
    name: "notification:send",
    description: "Send notifications",
    category: "Notifications",
  },
  {
    name: "booking:create",
    description: "Create manual bookings for customers",
    category: "Bookings",
  },
  {
    name: "booking:read",
    description: "View any booking details",
    category: "Bookings",
  },
  {
    name: "booking:update",
    description: "Modify or cancel any booking",
    category: "Bookings",
  },
  {
    name: "booking:delete",
    description: "Delete bookings/reservations",
    category: "Bookings",
  },
  {
    name: "feedback:update",
    description: "Approve or complete suggestions",
    category: "Feedback",
  },
  {
    name: "feedback:delete",
    description: "Delete suggestions and feedback",
    category: "Feedback",
  },
  {
    name: "kpis:complete",
    description: "Check off daily, weekly and monthly KPIs",
    category: "KPIs",
  },
  {
    name: "kpis:manage",
    description: "Create and manage KPI presets",
    category: "KPIs",
  },
  {
    name: "plans:manage",
    description: "Create, edit and delete access plans",
    category: "Pricing",
  },
  {
    name: "inventory:manage",
    description: "Manage the product catalogue and units",
    category: "Inventory",
  },
  {
    name: "inventory:sell",
    description: "Record sales and view the sales list",
    category: "Inventory",
  },
  {
    name: "events:manage",
    description: "Create, edit, publish and archive events",
    category: "Events",
  },
  {
    name: "events:review",
    description: "Review and change status of event applications",
    category: "Events",
  },
  {
    name: "events:notify",
    description: "Send event reminder emails",
    category: "Events",
  },
  {
    name: "events:view",
    description: "View assigned events and attendee rosters",
    category: "Events",
  },
];

export const seedPermissions = mutation({
  args: {},
  handler: async (ctx) => {
    const existing = await ctx.db.query("permissions").collect();
    const known = new Set(existing.map((p) => p.name));

    let added = 0;
    for (const perm of permissions) {
      if (known.has(perm.name)) continue;
      await ctx.db.insert("permissions", perm);
      added++;
    }

    return { success: true, data: { count: added } };
  },
});
/** Privileges an existing manager role gains for the events feature. */
const MANAGER_EVENT_PRIVILEGES = [
  "events:view",
  "events:review",
  "events:notify",
] as const;

/**
 * Idempotently seeds the instructor role with events:view and backfills any
 * existing manager role with the event review/notify/view privileges.
 */
export const seedEventRoles = mutation({
  args: {},
  handler: async (ctx) => {
    const instructor = await ctx.db
      .query("roles")
      .withIndex("by_name", (q) => q.eq("name", "instructor"))
      .unique();
    let instructorResult: "created" | "updated" | "exists";
    if (!instructor) {
      await ctx.db.insert("roles", {
        name: "instructor",
        description:
          "Event instructor — view assigned events and attendee rosters",
        privileges: ["events:view"],
      });
      instructorResult = "created";
    } else if (!instructor.privileges.includes("events:view")) {
      await ctx.db.patch(instructor._id, {
        privileges: [...instructor.privileges, "events:view"],
      });
      instructorResult = "updated";
    } else {
      instructorResult = "exists";
    }

    const manager = await ctx.db
      .query("roles")
      .withIndex("by_name", (q) => q.eq("name", "manager"))
      .unique();
    let managerResult: "updated" | "exists" | "missing";
    if (!manager) {
      managerResult = "missing";
    } else {
      const missing = MANAGER_EVENT_PRIVILEGES.filter(
        (privilege) => !manager.privileges.includes(privilege),
      );
      if (missing.length > 0) {
        await ctx.db.patch(manager._id, {
          privileges: [...manager.privileges, ...missing],
        });
        managerResult = "updated";
      } else {
        managerResult = "exists";
      }
    }

    return { instructor: instructorResult, manager: managerResult };
  },
});

export const makeSuperAdmin = internalMutation({
  args: { identity: v.string() },
  handler: async (ctx, args) => {
    const adminRole = await ctx.db
      .query("roles")
      .withIndex("by_name", (q) => q.eq("name", "admin"))
      .unique();

    if (!adminRole) {
      return {
        success: false,
        error: "Admin role not found. Run seedRoles first.",
      };
    }

    const existing = await ctx.db
      .query("identities")
      .withIndex("by_identity", (q) => q.eq("identity", args.identity))
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, {
        role: adminRole._id,
        updatedAt: new Date().toISOString(),
      });
      return {
        success: true,
        data: { identityId: existing._id, action: "updated" as const },
      };
    }

    const now = new Date().toISOString();
    const identityId = await ctx.db.insert("identities", {
      identity: args.identity,
      role: adminRole._id,
      createdAt: now,
      updatedAt: now,
    });

    return {
      success: true,
      data: { identityId, action: "created" as const },
    };
  },
});
