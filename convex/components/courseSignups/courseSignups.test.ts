/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

const application = {
  name: "Ada Wokoma",
  phone: "+2348030000000",
  city: "Port Harcourt",
  ageRange: "18-24" as const,
  mode: "physical" as const,
  hasLaptop: true,
  canInstall: true,
  blenderLevel: "none" as const,
};

describe("courseSignups component", () => {
  it("inserts an application and marks it new", async () => {
    const t = convexTest(schema, modules);
    const { id, duplicate } = await t.mutation(api.index.submit, application);

    expect(duplicate).toBe(false);

    const rows = await t.query(api.index.list, {});
    expect(rows).toHaveLength(1);
    expect(rows[0]._id).toBe(id);
    expect(rows[0].status).toBe("new");
  });

  it("returns the existing row when the same phone applies twice", async () => {
    const t = convexTest(schema, modules);
    const first = await t.mutation(api.index.submit, application);
    const second = await t.mutation(api.index.submit, {
      ...application,
      name: "Ada Again",
    });

    expect(second.duplicate).toBe(true);
    expect(second.id).toBe(first.id);

    const rows = await t.query(api.index.list, {});
    expect(rows).toHaveLength(1);
    expect(rows[0].name).toBe("Ada Wokoma");
  });

  it("updates review status", async () => {
    const t = convexTest(schema, modules);
    const { id } = await t.mutation(api.index.submit, application);

    await t.mutation(api.index.setStatus, { id, status: "confirmed" });

    const rows = await t.query(api.index.list, {});
    expect(rows[0].status).toBe("confirmed");
  });

  it("counts every application toward seats except skipped ones", async () => {
    const t = convexTest(schema, modules);
    await t.mutation(api.index.submit, application);
    const second = await t.mutation(api.index.submit, {
      ...application,
      phone: "+2348030000001",
    });
    await t.mutation(api.index.submit, {
      ...application,
      mode: "virtual" as const,
      phone: "+2348030000002",
    });
    const fourth = await t.mutation(api.index.submit, {
      ...application,
      mode: "virtual" as const,
      phone: "+2348030000003",
    });
    await t.mutation(api.index.setStatus, {
      id: second.id,
      status: "confirmed",
    });
    await t.mutation(api.index.setStatus, { id: fourth.id, status: "skipped" });

    expect(await t.query(api.index.seatCounts, {})).toMatchObject({
      physical: 2,
      virtual: 1,
    });
  });
});
