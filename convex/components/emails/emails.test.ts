// @vitest-environment node

import { render } from "@react-email/render";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import ReminderInPersonEmail from "./templates/reminder-in-person.email";
import ReminderOnlineEmail from "./templates/reminder-online.email";

const assetBaseUrl = "https://example.test/emails";

describe("emails component templates", () => {
  it("renders the in-person reminder with dynamic data", async () => {
    const html = await render(
      createElement(ReminderInPersonEmail, {
        firstName: "Ada",
        assetBaseUrl,
      }),
    );

    expect(html).toContain("Hi <!-- -->Ada<!-- -->,");
    expect(html).toContain("See you tomorrow");
    expect(html).toContain("Get directions");
    expect(html).toContain("help you set it up.");
    expect(html).not.toContain("day one");
    expect(html).toContain(`${assetBaseUrl}/work-hero.jpg`);
    expect(html).toContain(`src="${assetBaseUrl}/inspace-logo.png"`);
    expect(html).toContain(`src="${assetBaseUrl}/inspace-footer-logo.png"`);
    expect(html).toContain(`src="${assetBaseUrl}/instagram.png"`);
    expect(html).toContain(`src="${assetBaseUrl}/email.png"`);
  });

  it("renders the online reminder with its own copy", async () => {
    const html = await render(
      createElement(ReminderOnlineEmail, {
        firstName: "Ada",
        assetBaseUrl,
      }),
    );

    expect(html).toContain("See you tomorrow online");
    expect(html).toContain("Online — NGN 3,000");
    expect(html).toContain("before 10:00 tomorrow");
    expect(html).toContain("Get the course details");
  });
});
