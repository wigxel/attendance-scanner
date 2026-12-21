import { describe, expect, it } from "vitest";
import { buildBreadcrumbTrail } from "./breadcrumbs";

describe("buildBreadcrumbTrail", () => {
  it("returns nothing on public routes", () => {
    expect(buildBreadcrumbTrail("/")).toEqual([]);
    expect(buildBreadcrumbTrail("/reserve")).toEqual([]);
  });

  it("shows Account on the account page", () => {
    expect(buildBreadcrumbTrail("/account")).toEqual([{ label: "Account" }]);
  });

  it("builds linked admin sections with the current page last", () => {
    expect(buildBreadcrumbTrail("/admin/settings/team")).toEqual([
      { label: "Home", href: "/admin/dashboard" },
      { label: "Settings", href: "/admin/settings" },
      { label: "Team" },
    ]);
  });

  it("names dynamic ids and keeps subpages readable", () => {
    const eventId = "jd7c9x2m4v6b8n1q3w5e7r9t0y2u4i6o";
    expect(buildBreadcrumbTrail(`/admin/events/${eventId}/edit`)).toEqual([
      { label: "Home", href: "/admin/dashboard" },
      { label: "Events", href: "/admin/events" },
      { label: "Event", href: `/admin/events/${eventId}` },
      { label: "Edit" },
    ]);
    expect(buildBreadcrumbTrail("/admin/events/new")).toEqual([
      { label: "Home", href: "/admin/dashboard" },
      { label: "Events", href: "/admin/events" },
      { label: "New" },
    ]);
  });
});
