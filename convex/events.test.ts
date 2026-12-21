/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import { api, components, internal } from "./_generated/api";
import aclSchema from "./components/acl/schema";
import courseSignupsSchema from "./components/courseSignups/schema";
import notificationsSchema from "./components/notifications/schema";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");
const courseSignupsModules = import.meta.glob(
  "./components/courseSignups/**/*.ts",
);
const notificationModules = import.meta.glob(
  "./components/notifications/**/*.ts",
);
const aclModules = import.meta.glob("./components/acl/**/*.ts");

const setup = () => {
  const t = convexTest(schema, modules);
  t.registerComponent(
    "courseSignups",
    courseSignupsSchema,
    courseSignupsModules,
  );
  t.registerComponent(
    "notifications",
    notificationsSchema,
    notificationModules,
  );
  t.registerComponent("wigxel_acl", aclSchema, aclModules);
  return t;
};

const application = {
  name: "Ada Wokoma",
  phone: "+2348030000000",
  email: "ada@example.com",
  city: "Port Harcourt",
  ageRange: "18-24" as const,
  mode: "physical" as const,
  hasLaptop: true,
  canInstall: true,
  blenderLevel: "none" as const,
};

const seedAdmin = async (t: ReturnType<typeof setup>) => {
  await t.run(async (ctx) => {
    await ctx.db.insert("profile", {
      id: "admin-1",
      firstName: "Ada",
      lastName: "Admin",
      email: "admin@example.com",
      occupation: "None",
      role: "admin",
    });
    await ctx.runMutation(components.wigxel_acl.seed.seedRoles, {});
    await ctx.runMutation(components.wigxel_acl.seed.seedPermissions, {});
    await ctx.runMutation(components.wigxel_acl.seed.makeSuperAdmin, {
      identity: "admin-1",
    });
  });
  return t.withIdentity({ profile_id: "admin-1" });
};

describe("events.sendReminderEmails", () => {
  it("queues the right reminder template for confirmed applicants only", async () => {
    const t = setup();
    const admin = await seedAdmin(t);

    const physical = await t.mutation(components.courseSignups.index.submit, {
      ...application,
    });
    await t.mutation(components.courseSignups.index.setStatus, {
      id: physical.id,
      status: "confirmed",
    });

    const online = await t.mutation(components.courseSignups.index.submit, {
      ...application,
      name: "Tunde Online",
      email: "tunde@example.com",
      mode: "virtual" as const,
      phone: "+2348030000001",
    });
    await t.mutation(components.courseSignups.index.setStatus, {
      id: online.id,
      status: "confirmed",
    });

    const noEmail = await t.mutation(components.courseSignups.index.submit, {
      ...application,
      email: undefined,
      phone: "+2348030000002",
    });
    await t.mutation(components.courseSignups.index.setStatus, {
      id: noEmail.id,
      status: "confirmed",
    });

    const pending = await t.mutation(components.courseSignups.index.submit, {
      ...application,
      email: "pending@example.com",
      phone: "+2348030000003",
    });
    await t.mutation(components.courseSignups.index.setStatus, {
      id: pending.id,
      status: "chatted",
    });

    const result = await admin.mutation(api.events.sendReminderEmails, {});
    expect(result).toEqual({ queued: 2, duplicates: 0, withoutEmail: 1 });

    const rows = await t.query(internal.notifications.recent, {});
    expect(rows).toHaveLength(2);
    const physicalRow = rows.find((row) => row.to === "ada@example.com") as {
      template: string;
      templateData: Record<string, string>;
    };
    const onlineRow = rows.find((row) => row.to === "tunde@example.com") as {
      template: string;
      templateData: Record<string, string>;
    };
    expect(physicalRow.template).toBe("reminder-in-person");
    expect(physicalRow.templateData).toEqual({ firstName: "Ada" });
    expect(onlineRow.template).toBe("reminder-online");
    expect(onlineRow.templateData).toEqual({ firstName: "Tunde" });

    const again = await admin.mutation(api.events.sendReminderEmails, {});
    expect(again).toEqual({ queued: 0, duplicates: 2, withoutEmail: 1 });
    expect(await t.query(internal.notifications.recent, {})).toHaveLength(2);
  });

  it("rejects callers who are not reviewers", async () => {
    const t = setup();
    await expect(t.mutation(api.events.sendReminderEmails, {})).rejects.toThrow(
      "Authentication required.",
    );
  });
});
