"use client";

import { useMutation, useQuery } from "convex/react";
import { formatDate } from "date-fns";
import { Download, Mail } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  EmptyStateContent,
  EmptyStateDescription,
  EmptyStateTitle,
} from "@/components/empty-state";
import { StdTable } from "@/components/std-table";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import type { CourseStatus } from "@/lib/course-signups";
import { getErrorMessage } from "@/lib/error.helpers";
import { csvCell } from "@/lib/event-csv";
import { createLegacyApplicationColumns } from "./_components/legacy-application-columns";

const BLENDER_LABELS = {
  none: "None",
  basics: "Basics",
  model: "Can model",
} as const;

export default function EventApplicationsPage() {
  const applications = useQuery(api.events.listApplications, {});
  const setStatus = useMutation(api.events.setApplicationStatus);
  const sendReminderEmails = useMutation(api.events.sendReminderEmails);
  const [search, setSearch] = useState("");

  const changeStatus = useCallback(
    async (id: string, status: CourseStatus) => {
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

  const columns = useMemo(
    () => createLegacyApplicationColumns(changeStatus),
    [changeStatus],
  );

  async function remindConfirmed() {
    try {
      const result = await sendReminderEmails({});
      const extras = [
        result.duplicates > 0 && `${result.duplicates} already sent today`,
        result.withoutEmail > 0 &&
          `${result.withoutEmail} confirmed without an email`,
      ].filter(Boolean);
      toast.success(
        `Queued ${result.queued} reminder ${result.queued === 1 ? "email" : "emails"}`,
        { description: extras.join(" · ") || undefined },
      );
    } catch (error) {
      toast.error("Could not send reminders", {
        description: getErrorMessage(error),
      });
    }
  }

  if (applications === undefined) {
    return <Skeleton className="h-[60svh] w-full" />;
  }

  const physical = applications.filter((r) => r.mode === "physical").length;
  const virtual = applications.length - physical;
  const confirmedWithEmail = applications.filter(
    (r) => r.status === "confirmed" && r.email?.trim(),
  );
  const confirmedInPerson = confirmedWithEmail.filter(
    (r) => r.mode === "physical",
  ).length;
  const confirmedOnline = confirmedWithEmail.length - confirmedInPerson;

  function downloadCsv() {
    if (!applications) return;
    const header = [
      "created",
      "name",
      "phone",
      "email",
      "city",
      "age",
      "mode",
      "blender",
      "laptop",
      "can_install",
      "status",
    ];
    const lines = applications.map((row) =>
      [
        formatDate(row._creationTime, "dd MMM, HH:mm"),
        row.name,
        row.phone,
        row.email ?? "",
        row.city,
        row.ageRange,
        row.mode,
        BLENDER_LABELS[row.blenderLevel],
        row.hasLaptop ? "yes" : "no",
        row.canInstall ? "yes" : "no",
        row.status,
      ]
        .map(csvCell)
        .join(","),
    );
    const blob = new Blob([[header.join(","), ...lines].join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "3d-crash-course-applications.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6 py-4 md:py-8">
      <div className="flex flex-wrap items-start justify-between gap-4 px-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            3D crash course applications
          </h1>
          <p className="text-sm text-muted-foreground">
            {applications.length} applications · {physical} in person ·{" "}
            {virtual} online
          </p>
        </div>
        <ConfirmAction
          title="Send reminder emails?"
          description={`Queues a reminder email to ${confirmedWithEmail.length} confirmed ${confirmedWithEmail.length === 1 ? "applicant" : "applicants"} with an email address — ${confirmedInPerson} in person, ${confirmedOnline} online. Anyone already reminded today is skipped.`}
          confirmLabel="Send reminders"
          onConfirm={remindConfirmed}
        >
          <Button variant="outline" disabled={confirmedWithEmail.length === 0}>
            <Mail className="size-4" /> Send reminders
          </Button>
        </ConfirmAction>
      </div>

      <StdTable.Root
        columns={columns}
        data={applications}
        searchTerm={search}
        onSearchChange={setSearch}
        pageSize={10}
        initialColumnVisibility={{
          city: false,
          age: false,
          mode: false,
          blender: false,
          laptop: false,
        }}
      >
        <StdTable.Card>
          <StdTable.Header>
            <StdTable.SearchInput placeholder="Search by name, phone or city..." />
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
            emptyState={
              <EmptyStateContent>
                <EmptyStateTitle>No applications yet</EmptyStateTitle>
                <EmptyStateDescription>
                  Applications from /events/3d-crash-course land here.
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
