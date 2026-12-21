"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { formatDate } from "date-fns";
import { Pencil } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Doc } from "@/convex/_generated/dataModel";
import {
  EVENT_KIND_LABELS,
  EVENT_STATUS_LABELS,
  type EventStatus,
} from "@/lib/events";

const STATUS_VARIANT: Record<EventStatus, "secondary" | "success" | "outline"> =
  {
    draft: "secondary",
    published: "success",
    archived: "outline",
  };

export function createEventColumns(
  canManage: boolean,
): ColumnDef<Doc<"events">>[] {
  return [
    {
      id: "title",
      header: "Event",
      cell: ({ row }) => (
        <div>
          <Link
            href={`/admin/events/${row.original._id}`}
            className="font-medium underline-offset-4 hover:underline"
          >
            {row.original.title}
          </Link>
          <div className="text-xs text-muted-foreground">
            /events/{row.original.slug}
          </div>
        </div>
      ),
    },
    {
      id: "kind",
      header: "Kind",
      cell: ({ row }) => (
        <Badge variant="outline">{EVENT_KIND_LABELS[row.original.kind]}</Badge>
      ),
    },
    {
      id: "status",
      header: "Status",
      cell: ({ row }) => (
        <Badge variant={STATUS_VARIANT[row.original.status]}>
          {EVENT_STATUS_LABELS[row.original.status]}
        </Badge>
      ),
    },
    {
      id: "dates",
      header: "Dates",
      cell: ({ row }) => (
        <div>
          <div>{row.original.dates}</div>
          <div className="text-xs text-muted-foreground">
            {row.original.timeLabel}
          </div>
        </div>
      ),
    },
    {
      id: "venue",
      header: "Venue",
      cell: ({ row }) => row.original.venue,
    },
    {
      id: "options",
      header: "Options",
      cell: ({ row }) =>
        `${row.original.options.length} ${row.original.options.length === 1 ? "option" : "options"}`,
    },
    {
      id: "deadline",
      header: "Apply by",
      cell: ({ row }) =>
        formatDate(row.original.applyDeadline, "dd MMM yyyy, HH:mm"),
    },
    {
      id: "actions",
      header: "",
      cell: ({ row }) => (
        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href={`/admin/events/${row.original._id}`}>View</Link>
          </Button>
          {canManage ? (
            <Button variant="ghost" size="sm" asChild>
              <Link href={`/admin/events/${row.original._id}/edit`}>
                <Pencil className="size-4" /> Edit
              </Link>
            </Button>
          ) : null}
        </div>
      ),
    },
  ];
}
