export type AdminNavItem = {
  name: string;
  href: string;
  /** Any one of these privileges reveals the item. */
  privileges: string[];
};

export const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  {
    name: "Dashboard",
    href: "/admin/dashboard",
    privileges: [
      "reports:read",
      "booking:read",
      "inventory:manage",
      "inventory:sell",
      "settings:read",
      "user:read",
    ],
  },
  {
    name: "KPIs",
    href: "/admin/kpis",
    privileges: ["kpis:complete", "kpis:manage"],
  },
  {
    name: "Reservations",
    href: "/admin/reservations",
    privileges: ["booking:read", "booking:update"],
  },
  {
    name: "Customers",
    href: "/admin/customers",
    privileges: ["user:read", "attendance:read"],
  },
  {
    name: "Inventory",
    href: "/admin/inventory",
    privileges: ["inventory:manage", "inventory:sell"],
  },
  {
    name: "Environment",
    href: "/admin/environment",
    privileges: ["settings:read", "settings:update"],
  },
  {
    name: "Events",
    href: "/admin/events",
    privileges: [
      "events:manage",
      "events:review",
      "events:notify",
      "events:view",
    ],
  },
  {
    name: "Settings",
    href: "/admin/settings",
    privileges: [
      "settings:read",
      "settings:update",
      "user:assign:role",
      "plans:manage",
      "kpis:manage",
      "audit:read",
    ],
  },
];
