import type { MutationCtx } from "./_generated/server";
import { internalMutation } from "./_generated/server";
import { ensureAlert } from "./alerts";
import { TEN_MIN } from "./lib";

// — stale-feed watchdog: pushes an alert when the raw sensor feed to a
// room stops (newest reading older than 10 min). Runs on the app-level
// 2-min cron (convex/crons.ts). State lives in the config scratchpad,
// key roomMetrics_stale:<roomId> = JSON { startedAt, lastAlertAt } —
// same scratchpad as CURSOR_KEY + backfill heartbeat.

const HOUR_MS = 60 * 60 * 1000;

const STALE_KEY = (roomId: string) => `roomMetrics_stale:${roomId}`;

const HOUR_BUCKET = (timestamp: number) => Math.floor(timestamp / HOUR_MS);

type StaleState = { startedAt: number; lastAlertAt: number };

// distinct roomIds that have ever sent a reading: one index seek per
// room, so this stays cheap however many rows pile up behind it.
// gt("") skips legacy rows with no roomId at all.
async function distinctRoomIds(ctx: MutationCtx): Promise<string[]> {
  const rooms: string[] = [];
  let after = "";
  for (;;) {
    const row = await ctx.db
      .query("roomMetrics")
      .withIndex("by_room", (q) => q.gt("roomId", after))
      .order("asc")
      .first();
    if (!row?.roomId) break;
    rooms.push(row.roomId);
    after = row.roomId;
  }
  return rooms;
}

export const checkStaleFeed = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();

    for (const roomId of await distinctRoomIds(ctx)) {
      const latest = await ctx.db
        .query("roomMetrics")
        .withIndex("by_room_and_timestamp", (q) => q.eq("roomId", roomId))
        .order("desc")
        .first();
      const lastAt = latest?.timestamp;
      if (lastAt === undefined) continue;

      const stateRow = await ctx.db
        .query("config")
        .withIndex("by_key", (q) => q.eq("key", STALE_KEY(roomId)))
        .unique();

      if (now - lastAt < TEN_MIN) {
        // feed alive again: one recovery alert, then clear the scratchpad
        if (stateRow) {
          const state = JSON.parse(stateRow.value) as StaleState;
          const offlineMin = Math.round((now - state.startedAt) / 60000);
          await ensureAlert(ctx, {
            type: "stale_feed_recovered",
            roomId,
            dedupeKey: `room-stale-recovered:${roomId}:${state.startedAt}`,
            detail: `Sensor feed resumed after ~${offlineMin} min offline`,
            severity: "warning",
          });
          await ctx.db.delete(stateRow._id);
        }
        continue;
      }

      // stale: first alert fires on crossing 10 min (lastAlertAt starts 0),
      // then hourly while it stays stale
      const state: StaleState = stateRow
        ? (JSON.parse(stateRow.value) as StaleState)
        : { startedAt: lastAt + TEN_MIN, lastAlertAt: 0 };

      if (now - state.lastAlertAt < HOUR_MS) continue;

      // hour bucket of the alert time, so every repeat gets a fresh
      // dedupeKey and 2-min cron re-runs within the hour stay deduped
      const staleMin = Math.round((now - state.startedAt) / 60000);
      const created = await ensureAlert(ctx, {
        type: "stale_feed",
        roomId,
        dedupeKey: `room-stale:${roomId}:${HOUR_BUCKET(now)}`,
        detail: `No sensor readings for ~${staleMin} min`,
        severity: "warning",
      });

      const next = {
        ...state,
        lastAlertAt: created ? now : state.lastAlertAt,
      };
      if (stateRow)
        await ctx.db.patch(stateRow._id, { value: JSON.stringify(next) });
      else
        await ctx.db.insert("config", {
          key: STALE_KEY(roomId),
          value: JSON.stringify(next),
        });
    }
  },
});
