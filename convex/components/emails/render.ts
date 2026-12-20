import { v } from "convex/values";
import type { ComponentType } from "react";
import { createElement } from "react";
import { action } from "./_generated/server";
import type { ReminderEmailProps } from "./templates/components/reminder-email.email";

export type EmailTemplateName = "reminder-in-person" | "reminder-online";

async function loadTemplate(
  name: EmailTemplateName,
): Promise<ComponentType<ReminderEmailProps>> {
  switch (name) {
    case "reminder-in-person":
      return (await import("./templates/reminder-in-person.email")).default;
    case "reminder-online":
      return (await import("./templates/reminder-online.email")).default;
  }
}

export const render = action({
  args: {
    template: v.union(
      v.literal("reminder-in-person"),
      v.literal("reminder-online"),
    ),
    data: v.record(v.string(), v.string()),
    assetBaseUrl: v.string(),
  },
  returns: v.object({ html: v.string() }),
  handler: async (_ctx, args) => {
    const { render } = await import("@react-email/render");
    const template = await loadTemplate(args.template);
    const props = {
      ...args.data,
      assetBaseUrl: args.assetBaseUrl,
    } as ReminderEmailProps;
    const html = await render(createElement(template, props));
    return { html };
  },
});
