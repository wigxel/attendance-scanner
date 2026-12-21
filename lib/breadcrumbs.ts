import { ADMIN_NAV_ITEMS } from "./admin-nav";

export type BreadcrumbTrailItem = {
  label: string;
  href?: string;
};

const SECTION_LABELS: Record<string, string> = {
  new: "New",
  edit: "Edit",
  legacy: "Legacy 3D course",
  bookings: "Bookings",
  create: "Create",
  products: "Products",
  purchases: "Purchases",
  sales: "Sales",
  cash: "Cash",
  metrics: "Metrics",
  receivables: "Receivables",
  stock: "Stock",
  suppliers: "Suppliers",
  units: "Units",
  permissions: "Permissions",
  roles: "Roles",
  team: "Team",
};

const DYNAMIC_LABELS: Record<string, string> = {
  events: "Event",
  kpis: "Staff",
  purchases: "Purchase",
  inventory: "Details",
};

const LOOKS_LIKE_ID = /^[a-z0-9_-]{16,}$/i;

function labelForSegment(segment: string, section: string): string {
  const navItem = ADMIN_NAV_ITEMS.find(
    (item) => item.href === `/admin/${segment}`,
  );
  if (navItem) return navItem.name;

  const known = SECTION_LABELS[segment];
  if (known) return known;

  if (LOOKS_LIKE_ID.test(segment)) {
    return DYNAMIC_LABELS[section] ?? "Details";
  }

  return segment
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function adminTrail(segments: string[]): BreadcrumbTrailItem[] {
  if (segments.length === 1) return [{ label: "Home" }];

  const [, ...rest] = segments;
  const section = rest[0];
  const trail: BreadcrumbTrailItem[] = [
    { label: "Home", href: "/admin/dashboard" },
  ];
  let path = "/admin";

  rest.forEach((segment, index) => {
    path += `/${segment}`;
    const label = labelForSegment(segment, section);
    const isLast = index === rest.length - 1;
    trail.push(isLast ? { label } : { label, href: path });
  });

  return trail;
}

function accountTrail(segments: string[]): BreadcrumbTrailItem[] {
  if (segments.length === 1) return [{ label: "Account" }];

  const [, ...rest] = segments;
  const trail: BreadcrumbTrailItem[] = [{ label: "Account", href: "/account" }];
  let path = "/account";

  rest.forEach((segment, index) => {
    path += `/${segment}`;
    const label = labelForSegment(segment, "account");
    const isLast = index === rest.length - 1;
    trail.push(isLast ? { label } : { label, href: path });
  });

  return trail;
}

/**
 * Breadcrumb trail for the account/admin header. Returns an empty list for
 * public routes so the header stays clean outside the workspace.
 */
export function buildBreadcrumbTrail(pathname: string): BreadcrumbTrailItem[] {
  const segments = pathname
    .split("/")
    .filter(Boolean)
    .map((segment) => {
      try {
        return decodeURIComponent(segment);
      } catch {
        return segment;
      }
    });
  if (segments.length === 0) return [];
  if (segments[0] === "admin") return adminTrail(segments);
  if (segments[0] === "account") return accountTrail(segments);
  return [];
}
