"use client";

import { useMutation, useQuery } from "convex/react";
import { formatDate } from "date-fns";
import { Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  EmptyStateContent,
  EmptyStateDescription,
  EmptyStateTitle,
} from "@/components/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import { usePrivilege } from "@/hooks/usePrivilege";
import { getErrorMessage } from "@/lib/error.helpers";
import {
  EVENT_KIND_LABELS,
  EVENT_PRIVILEGES,
  EVENT_STATUS_LABELS,
} from "@/lib/events";
import { ApplicationsPanel } from "../_components/applications-panel";

export default function EventDetailPage() {
  const router = useRouter();
  const params = useParams<{ eventId: string }>();
  const eventId = params.eventId;
  const events = useQuery(api.eventSignups.listEvents, {});
  const deleteEvent = useMutation(api.eventSignups.deleteEvent);
  const { valid: canManage } = usePrivilege(EVENT_PRIVILEGES.manage);
  const { valid: canReview } = usePrivilege(EVENT_PRIVILEGES.review);

  if (events === undefined) {
    return <Skeleton className="h-[60svh] w-full" />;
  }

  const event = events.find((row) => String(row._id) === eventId);
  if (!event) {
    return (
      <div className="p-8">
        <EmptyStateContent>
          <EmptyStateTitle>Event not found</EmptyStateTitle>
          <EmptyStateDescription>
            It may not exist, or you are not assigned to it.
          </EmptyStateDescription>
        </EmptyStateContent>
        <Button variant="outline" className="mt-4" asChild>
          <Link href="/admin/events">Back to events</Link>
        </Button>
      </div>
    );
  }

  const handleDelete = async () => {
    try {
      await deleteEvent({ id: event._id });
      toast.success("Event deleted");
      router.push("/admin/events");
    } catch (error) {
      toast.error("Could not delete event", {
        description: getErrorMessage(error),
      });
    }
  };

  return (
    <div className="space-y-6 p-4 md:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <Button variant="ghost" size="sm" asChild className="-ml-2">
            <Link href="/admin/events">← All events</Link>
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">{event.title}</h1>
            <Badge variant="outline">{EVENT_KIND_LABELS[event.kind]}</Badge>
            <Badge
              variant={event.status === "published" ? "success" : "secondary"}
            >
              {EVENT_STATUS_LABELS[event.status]}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            {event.dates} · {event.timeLabel} · {event.venue}
          </p>
          <p className="text-xs text-muted-foreground">
            /events/{event.slug} · Apply by{" "}
            {formatDate(event.applyDeadline, "dd MMM yyyy, HH:mm")}
          </p>
        </div>
        {canManage ? (
          <div className="flex gap-2">
            <Button variant="outline" asChild>
              <Link href={`/admin/events/${event._id}/edit`}>
                <Pencil className="size-4" /> Edit event
              </Link>
            </Button>
            <ConfirmAction
              title="Delete this event?"
              description="This permanently removes the event. Events with applications cannot be deleted — archive those instead."
              confirmLabel="Delete"
              onConfirm={handleDelete}
            >
              <Button variant="destructive">
                <Trash2 className="size-4" /> Delete
              </Button>
            </ConfirmAction>
          </div>
        ) : null}
      </div>

      <ApplicationsPanel event={event} canReview={Boolean(canReview)} />
    </div>
  );
}
