"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { InboxBell } from "@/components/notifications/inbox-bell";
import { usePrivilege } from "@/hooks/usePrivilege";
import { ADMIN_NAV_ITEMS, type AdminNavItem } from "@/lib/admin-nav";
import { cn } from "@/lib/utils";

function AdminNavLink({
  item,
  pathname,
}: {
  item: AdminNavItem;
  pathname: string;
}) {
  const { valid } = usePrivilege(item.privileges, { require: "any" });
  if (!valid) return null;

  const isActive = pathname.startsWith(item.href);
  return (
    <Link
      href={item.href}
      className={cn(
        "px-3 py-2 rounded-md text-sm font-medium transition-colors",
        isActive
          ? "bg-foreground/5 text-foreground"
          : "text-muted-foreground hover:bg-background hover:text-foreground dark:hover:text-foreground",
      )}
    >
      {item.name}
    </Link>
  );
}

export function Navbar() {
  const pathname = usePathname();

  return (
    <nav className="w-full border-b bg-background">
      <div className="mx-auto overflow-x-scroll md:overflow-hidden flex h-14 md:container items-center">
        <div className="flex flex-1 pl-6 gap-2">
          <div className="flex gap-4">
            {ADMIN_NAV_ITEMS.map((item) => (
              <AdminNavLink key={item.name} item={item} pathname={pathname} />
            ))}
          </div>
        </div>

        <div className="sticky border-s border-border right-0 z-10 flex items-center bg-background pl-2 pr-6 md:static md:pr-0">
          <InboxBell />
        </div>
      </div>
    </nav>
  );
}
