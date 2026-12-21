"use client";

import { useMutation, useQuery } from "convex/react";
import { formatDate } from "date-fns";
import { Download } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  EmptyStateContent,
  EmptyStateDescription,
  EmptyStateTitle,
} from "@/components/empty-state";
import { StdTable } from "@/components/std-table";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import type {
  Doc,
  Id,
} from "@/convex/components/eventService/_generated/dataModel";
import { getErrorMessage } from "@/lib/error.helpers";
import { buildApplicationsCsv } from "@/lib/event-csv";
import { getEventSchema } from "@/lib/event-schemas";
import type { ApplicationStatus, PaymentStatus } from "@/lib/events";
import { createApplicationColumns } from "./application-columns";

type Event = Doc<"events">;

export function ApplicationsPanel({
  event,
  canReview,
}: {
  event: Event;
  canReview: boolean;
}) {
  const router = useRouter();
  const applications = useQuery(api.eventSignups.listEventApplications, {
    eventId: event._id,
  });
  const setStatus = useMutation(api.eventSignups.setApplicationStatus);
  const setPaymentStatus = useMutation(api.eventSignups.setPaymentStatus);
  const [search, setSearch] = useState("");
  const schema = useMemo(
    () => getEventSchema(event.schemaKey),
    [event.schemaKey],
  );

  const handleStatusChange = useCallback(
    async (id: Id<"eventApplications">, status: ApplicationStatus) => {
      try {
        await setStatus({ id, status });
        toast.success(`Marked ${status}`);
      } catch (error) {
        toast.error("Could not update status", {
          description: getErrorMessage(error),
        });
      }
    },
    [setStatus],
  );

  const handlePaymentChange = useCallback(
    async (id: Id<"eventApplications">, paymentStatus: PaymentStatus) => {
      try {
        await setPaymentStatus({ id, paymentStatus });
        toast.success("Payment status updated");
      } catch (error) {
        toast.error("Could not update payment status", {
          description: getErrorMessage(error),
        });
      }
    },
    [setPaymentStatus],
  );

  const columns = useMemo(
    () =>
      createApplicationColumns({
        event,
        schema,
        canReview,
        onStatusChange: handleStatusChange,
        onPaymentChange: handlePaymentChange,
      }),
    [event, schema, canReview, handleStatusChange, handlePaymentChange],
  );

  if (applications === undefined) {
    return <Skeleton className="h-[50svh] w-full" />;
  }

  function downloadCsv() {
    if (!applications) return;
    const csv = buildApplicationsCsv({
      options: event.options,
      schema,
      applications,
      formatTimestamp: (ms) => formatDate(ms, "dd MMM yyyy, HH:mm"),
    });
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${event.slug}-applications.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <div className="px-6">
        <h2 className="text-lg font-medium text-foreground">Applications</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {applications.length}{" "}
          {applications.length === 1 ? "application" : "applications"}
        </p>
      </div>

      <StdTable.Root
        columns={columns}
        data={applications}
        searchTerm={search}
        onSearchChange={setSearch}
        pageSize={10}
      >
        <StdTable.Card>
          <StdTable.Header>
            <StdTable.SearchInput placeholder="Search by name, phone or email..." />
            <div className="ml-auto flex items-center gap-2">
              <StdTable.ColumnSelector />
              <Button
                variant="outline"
                onClick={downloadCsv}
                disabled={applications.length === 0}
              >
                <Download className="size-4" /> Export CSV
              </Button>
            </div>
          </StdTable.Header>
          <StdTable.CardBody
            onRowClick={(application: { _id: string }) =>
              router.push(
                `/admin/events/${event._id}/applications/${application._id}`,
              )
            }
            emptyState={
              <EmptyStateContent>
                <EmptyStateTitle>No applications yet</EmptyStateTitle>
                <EmptyStateDescription>
                  Applications from the public event page land here.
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
