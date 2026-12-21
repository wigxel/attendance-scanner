"use client";

import { useQuery } from "convex/react";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  EmptyStateContent,
  EmptyStateDescription,
  EmptyStateTitle,
} from "@/components/empty-state";
import { StdTable } from "@/components/std-table";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import { usePrivilege } from "@/hooks/usePrivilege";
import { EVENT_PRIVILEGES } from "@/lib/events";
import { createEventColumns } from "./_components/event-columns";

export default function AdminEventsPage() {
  const events = useQuery(api.eventSignups.listEvents, {});
  const { valid: canManage, isLoading: manageLoading } = usePrivilege(
    EVENT_PRIVILEGES.manage,
  );
  const { valid: canReview } = usePrivilege(EVENT_PRIVILEGES.review);
  const [search, setSearch] = useState("");
  const columns = useMemo(
    () => createEventColumns(Boolean(canManage)),
    [canManage],
  );

  if (events === undefined || manageLoading) {
    return <Skeleton className="h-[60svh] w-full" />;
  }

  return (
    <div className="space-y-6 py-4 md:py-8">
      <div className="flex flex-wrap px-6 items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Events</h1>
          <p className="text-sm text-muted-foreground">
            Courses and meetups with their own signup forms, options and
            attendee rosters.
          </p>
        </div>

        <div className="flex gap-2">
          {canReview ? (
            <Button variant="outline" asChild>
              <Link href="/admin/events/legacy">Legacy 3D course</Link>
            </Button>
          ) : null}

          {canManage ? (
            <Button asChild>
              <Link href="/admin/events/new">
                <Plus className="size-4" /> New event
              </Link>
            </Button>
          ) : null}
        </div>
      </div>

      <StdTable.Root
        columns={columns}
        data={events}
        searchTerm={search}
        onSearchChange={setSearch}
        pageSize={10}
        initialColumnVisibility={{
          kind: false,
          options: false,
          deadline: false,
        }}
      >
        <StdTable.Card>
          <StdTable.Header>
            <StdTable.SearchInput placeholder="Search events..." />
            <StdTable.ColumnSelector />
          </StdTable.Header>
          <StdTable.CardBody
            emptyState={
              <EmptyStateContent>
                <EmptyStateTitle>No events yet</EmptyStateTitle>
                <EmptyStateDescription>
                  Create your first course or meetup to start taking signups.
                </EmptyStateDescription>
              </EmptyStateContent>
            }
          />
          <StdTable.Footer>
            <StdTable.Pagination />
          </StdTable.Footer>
        </StdTable.Card>
      </StdTable.Root>
    </div>
  );
}
