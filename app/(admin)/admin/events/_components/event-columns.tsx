"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { formatDate } from "date-fns";
import { Eye, MoreVertical, Pencil } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Doc } from "@/convex/components/eventService/_generated/dataModel";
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

export type AdminEventRow = Doc<"events"> & {
  hasUnpublishedChanges: boolean;
};

export function createEventColumns(
  canManage: boolean,
): ColumnDef<AdminEventRow>[] {
  return [
    {
      id: "title",
      header: "Event",
      cell: ({ row }) => (
        <div>
          <Link
            href={`/admin/events/${row.original._id}`}
            onClick={(event) => event.stopPropagation()}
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
        <div className="flex flex-col items-start gap-1">
          <Badge variant={STATUS_VARIANT[row.original.status]}>
            {EVENT_STATUS_LABELS[row.original.status]}
          </Badge>
          {row.original.status === "published" &&
          row.original.hasUnpublishedChanges ? (
            <Badge variant="warning">Unpublished changes</Badge>
          ) : null}
        </div>
      ),
    },
    {
      id: "dates",
      header: "Dates",
      cell: ({ row }) => (
        <div>
          {formatDate(row.original.startsAt, "dd MMM yyyy, HH:mm")} →{" "}
          {formatDate(row.original.endsAt, "dd MMM yyyy, HH:mm")}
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
        <div className="flex justify-end">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Actions for ${row.original.title}`}
                onClick={(event) => event.stopPropagation()}
              >
                <MoreVertical className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild>
                <Link href={`/admin/events/${row.original._id}`}>
                  <Eye className="size-4" /> View
                </Link>
              </DropdownMenuItem>
              {canManage ? (
                <DropdownMenuItem asChild>
                  <Link href={`/admin/events/${row.original._id}/edit`}>
                    <Pencil className="size-4" /> Edit
                  </Link>
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    },
  ];
}
