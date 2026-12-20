"use client";

import { useMutation, useQuery } from "convex/react";
import { formatDate } from "date-fns";
import { Download, Mail } from "lucide-react";
import { toast } from "sonner";
import {
  EmptyState,
  EmptyStateContent,
  EmptyStateDescription,
  EmptyStateTitle,
} from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/ui/confirm-action";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { api } from "@/convex/_generated/api";
import { COURSE_STATUS, type CourseStatus } from "@/lib/course-signups";
import { getErrorMessage } from "@/lib/error.helpers";

const BLENDER_LABELS = {
  none: "None",
  basics: "Basics",
  model: "Can model",
} as const;

// Minimal review surface: newest first, one status control per row, and a CSV
// the team can share. The row count is small (under 50 by design), so a plain
// table beats a paginated data table here.
export default function EventApplicationsPage() {
  const applications = useQuery(api.events.listApplications, {});
  const setStatus = useMutation(api.events.setApplicationStatus);
  const sendReminderEmails = useMutation(api.events.sendReminderEmails);

  async function changeStatus(id: string, status: CourseStatus) {
    try {
      await setStatus({ id, status });
      toast.success(`Marked ${status}`);
    } catch (error) {
      toast.error("Could not update status", {
        description: getErrorMessage(error),
      });
    }
  }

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
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-10 w-64" />
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
      </div>
    );
  }

  if (applications.length === 0) {
    return (
      <EmptyState isEmpty>
        <EmptyStateContent>
          <EmptyStateTitle>No applications yet</EmptyStateTitle>
          <EmptyStateDescription>
            Applications from /events/3d-crash-course land here.
          </EmptyStateDescription>
        </EmptyStateContent>
      </EmptyState>
    );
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
    const rows = applications;
    if (!rows) return;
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
    const lines = rows.map((row) =>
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
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            3D crash course applications
          </h1>
          <p className="text-muted-foreground text-sm">
            {applications.length} applications · {physical} in person ·{" "}
            {virtual} online
          </p>
        </div>
        <div className="flex gap-2">
          <ConfirmAction
            title="Send reminder emails?"
            description={`Queues a reminder email to ${confirmedWithEmail.length} confirmed ${confirmedWithEmail.length === 1 ? "applicant" : "applicants"} with an email address — ${confirmedInPerson} in person, ${confirmedOnline} online. Anyone already reminded today is skipped.`}
            confirmLabel="Send reminders"
            onConfirm={remindConfirmed}
          >
            <Button
              variant="outline"
              disabled={confirmedWithEmail.length === 0}
            >
              <Mail /> Send reminders
            </Button>
          </ConfirmAction>
          <Button variant="outline" onClick={downloadCsv}>
            <Download /> Export CSV
          </Button>
        </div>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Applied</TableHead>
            <TableHead>Name</TableHead>
            <TableHead>WhatsApp</TableHead>
            <TableHead>City</TableHead>
            <TableHead>Age</TableHead>
            <TableHead>Mode</TableHead>
            <TableHead>Blender</TableHead>
            <TableHead>Laptop</TableHead>
            <TableHead>Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {applications.map((row) => (
            <TableRow key={row._id}>
              <TableCell className="whitespace-nowrap">
                {formatDate(row._creationTime, "dd MMM, HH:mm")}
              </TableCell>
              <TableCell className="font-medium">{row.name}</TableCell>
              <TableCell>
                <a
                  className="underline underline-offset-4"
                  href={`https://wa.me/${row.phone}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {row.phone}
                </a>
              </TableCell>
              <TableCell>{row.city}</TableCell>
              <TableCell>{row.ageRange}</TableCell>
              <TableCell>
                {row.mode === "physical" ? "In person" : "Online"}
              </TableCell>
              <TableCell>{BLENDER_LABELS[row.blenderLevel]}</TableCell>
              <TableCell>
                {row.hasLaptop
                  ? row.canInstall
                    ? "Yes"
                    : "Yes, needs help"
                  : "No"}
              </TableCell>
              <TableCell>
                <Select
                  value={row.status}
                  onValueChange={(value) =>
                    changeStatus(row._id, value as CourseStatus)
                  }
                >
                  <SelectTrigger size="sm" className="w-32">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {COURSE_STATUS.map((status) => (
                      <SelectItem
                        key={status}
                        value={status}
                        className="capitalize"
                      >
                        {status}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function csvCell(value: string): string {
  if (/[",\n]/.test(value)) {
    return `"${value.replaceAll('"', '""')}"`;
  }
  return value;
}
