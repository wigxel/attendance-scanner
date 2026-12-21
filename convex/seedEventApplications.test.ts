/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import { components, internal } from "./_generated/api";
import eventsSchema from "./components/eventService/schema";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");
const eventsModules = import.meta.glob("./components/eventService/**/*.ts");

const setup = () => {
  const t = convexTest(schema, modules);
  t.registerComponent("eventService", eventsSchema, eventsModules);
  return t;
};

describe("seedEventApplications", () => {
  it("creates a demo event with sample applications and is idempotent", async () => {
    const t = setup();
    const dryRun = await t.mutation(internal.seed.seedEventApplications, {
      dryRun: true,
    });
    expect(dryRun.message).toContain("seed 6 applications");
    expect(
      await t.query(components.eventService.index.listEvents, {}),
    ).toHaveLength(0);

    const first = await t.mutation(internal.seed.seedEventApplications, {
      dryRun: false,
    });
    expect(first.ids).toHaveLength(6);
    const events = await t.query(components.eventService.index.listEvents, {});
    expect(events).toHaveLength(1);
    expect(events[0]?.status).toBe("published");
    expect(events[0]?.publishedSnapshot?.title).toBe("Demo Design Course");
    expect(
      await t.query(components.eventService.index.listApplicationsByEvent, {
        eventId: first.eventId,
      }),
    ).toHaveLength(6);

    const second = await t.mutation(internal.seed.seedEventApplications, {
      dryRun: false,
    });
    expect(second.ids).toHaveLength(0);
    expect(
      await t.query(components.eventService.index.listApplicationsByEvent, {
        eventId: first.eventId,
      }),
    ).toHaveLength(6);
  });

  it("reports a missing event slug", async () => {
    const t = setup();
    const result = await t.mutation(internal.seed.seedEventApplications, {
      dryRun: false,
      eventSlug: "nope",
    });
    expect(result.message).toContain("No event found");
  });
});
