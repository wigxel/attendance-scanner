import aggregate from "@convex-dev/aggregate/convex.config";
import { defineApp } from "convex/server";
import access_control_list from "./components/acl/convex.config";
import courseSignups from "./components/courseSignups/convex.config";
import emails from "./components/emails/convex.config";
import eventService from "./components/eventService/convex.config";
import inbox from "./components/inbox/convex.config";
import inventory from "./components/inventory/convex.config";
import notifications from "./components/notifications/convex.config";
import roomMetrics from "./components/roomMetrics/convex.config";

const app = defineApp();
app.use(access_control_list);
app.use(courseSignups);
app.use(eventService);
app.use(emails);
app.use(roomMetrics);
app.use(notifications);
app.use(inbox);
app.use(inventory);
app.use(aggregate);
app.use(aggregate, { name: "customerStats" });

export default app;
