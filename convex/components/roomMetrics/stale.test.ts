/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

const baseReading = {
  temperature: 22,
  humidity: 50,
  pressure: 1013,
};

const MIN = 60 * 1000;

const run = (t: ReturnType<typeof convexTest>) =>
  t.mutation(internal.stale.checkStaleFeed, {});

describe("roomMetrics.staleFeed", () => {
  it("does nothing while the feed is fresh", async () => {
    const t = convexTest(schema, modules);
    await t.mutation(api.index.store, {
      ...baseReading,
      timestamp: Date.now() - 2 * MIN,
    });

    await run(t);

    const rows = await t.query(api.alerts.recentAlerts, {});
    expect(rows).toHaveLength(0);
  });

  it("alerts once when readings stop for 10+ min, without re-alerting within the hour", async () => {
    const t = convexTest(schema, modules);
    await t.mutation(api.index.store, {
      ...baseReading,
      timestamp: Date.now() - 20 * MIN,
    });

    await run(t);
    const first = await t.query(api.alerts.recentAlerts, {});
    expect(first).toHaveLength(1);
    expect(first[0]?.type).toBe("stale_feed");

    // 2-min cron re-run: state exists and lastAlertAt is fresh → no new alert
    await run(t);
    const again = await t.query(api.alerts.recentAlerts, {});
    expect(again).toHaveLength(1);
  });

  it("clears state and alerts recovery when the feed resumes", async () => {
    const t = convexTest(schema, modules);
    await t.mutation(api.index.store, {
      ...baseReading,
      timestamp: Date.now() - 20 * MIN,
    });
    await run(t);

    await t.mutation(api.index.store, {
      ...baseReading,
      timestamp: Date.now(),
    });
    await run(t);

    const rows = await t.query(api.alerts.recentAlerts, {});
    expect(
      rows.filter((row) => row.type === "stale_feed_recovered"),
    ).toHaveLength(1);

    // state cleared: a second fresh run must not re-alert recovery
    await run(t);
    const after = await t.query(api.alerts.recentAlerts, {});
    expect(
      after.filter((row) => row.type === "stale_feed_recovered"),
    ).toHaveLength(1);
  });

  it("tracks rooms independently", async () => {
    const t = convexTest(schema, modules);
    // room A stale, room B fresh
    await t.mutation(api.index.store, {
      ...baseReading,
      roomId: "room-a",
      timestamp: Date.now() - 30 * MIN,
    });
    await t.mutation(api.index.store, {
      ...baseReading,
      roomId: "room-b",
      timestamp: Date.now(),
    });

    await run(t);

    const rows = await t.query(api.alerts.recentAlerts, {});
    expect(
      rows.filter(
        (row) => row.type === "stale_feed" && row.roomId === "room-a",
      ),
    ).toHaveLength(1);
    expect(rows.filter((row) => row.roomId === "room-b")).toHaveLength(0);
  });
});
