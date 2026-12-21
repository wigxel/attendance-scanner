"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { formatDate } from "date-fns";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Doc } from "@/convex/components/courseSignups/_generated/dataModel";
import { COURSE_STATUS, type CourseStatus } from "@/lib/course-signups";

type Application = Doc<"applications">;

const BLENDER_LABELS = {
  none: "None",
  basics: "Basics",
  model: "Can model",
} as const;

export function createLegacyApplicationColumns(
  onChangeStatus: (id: string, status: CourseStatus) => void,
): ColumnDef<Application>[] {
  return [
    {
      id: "applied",
      header: "Applied",
      accessorFn: (row) => formatDate(row._creationTime, "dd MMM yyyy, HH:mm"),
      cell: ({ row }) =>
        formatDate(row.original._creationTime, "dd MMM yyyy, HH:mm"),
    },
    {
      id: "name",
      header: "Name",
      accessorKey: "name",
      cell: ({ row }) => (
        <span className="font-medium">{row.original.name}</span>
      ),
    },
    {
      id: "phone",
      header: "WhatsApp",
      accessorKey: "phone",
      cell: ({ row }) => (
        <a
          className="underline underline-offset-4"
          href={`https://wa.me/${row.original.phone}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          {row.original.phone}
        </a>
      ),
    },
    {
      id: "city",
      header: "City",
      accessorKey: "city",
      cell: ({ row }) => row.original.city,
    },
    {
      id: "age",
      header: "Age",
      accessorKey: "ageRange",
      cell: ({ row }) => row.original.ageRange,
    },
    {
      id: "mode",
      header: "Mode",
      accessorFn: (row) => (row.mode === "physical" ? "In person" : "Online"),
      cell: ({ row }) =>
        row.original.mode === "physical" ? "In person" : "Online",
    },
    {
      id: "blender",
      header: "Blender",
      accessorFn: (row) => BLENDER_LABELS[row.blenderLevel],
      cell: ({ row }) => BLENDER_LABELS[row.original.blenderLevel],
    },
    {
      id: "laptop",
      header: "Laptop",
      accessorFn: (row) =>
        row.hasLaptop ? (row.canInstall ? "Yes" : "Yes, needs help") : "No",
      cell: ({ row }) =>
        row.original.hasLaptop
          ? row.original.canInstall
            ? "Yes"
            : "Yes, needs help"
          : "No",
    },
    {
      id: "status",
      header: "Status",
      cell: ({ row }) => (
        <Select
          value={row.original.status}
          onValueChange={(value) =>
            onChangeStatus(row.original._id, value as CourseStatus)
          }
        >
          <SelectTrigger size="sm" className="w-32">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {COURSE_STATUS.map((status) => (
              <SelectItem key={status} value={status} className="capitalize">
                {status}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ),
    },
  ];
}
