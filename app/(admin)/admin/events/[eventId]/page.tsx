"use client";

import { useMutation, useQuery } from "convex/react";
import { Pencil, Send, Trash2 } from "lucide-react";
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
  const setEventStatus = useMutation(api.eventSignups.setEventStatus);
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

  const handlePublish = async () => {
    try {
      await setEventStatus({ id: event._id, status: "published" });
      toast.success(
        event.status === "published" ? "Changes published" : "Event published",
      );
    } catch (error) {
      toast.error("Could not publish event", {
        description: getErrorMessage(error),
      });
    }
  };

  const needsPublish =
    event.status === "draft" ||
    (event.status === "published" && event.hasUnpublishedChanges);
  const publishLabel =
    event.status === "published" ? "Publish changes" : "Publish event";

  return (
    <div className="space-y-6 p-4 md:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4 px-6">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">{event.title}</h1>
            <Badge variant="outline">{EVENT_KIND_LABELS[event.kind]}</Badge>
            <Badge
              variant={event.status === "published" ? "success" : "secondary"}
            >
              {EVENT_STATUS_LABELS[event.status]}
            </Badge>
            {event.status === "published" && event.hasUnpublishedChanges ? (
              <Badge variant="warning">Unpublished changes</Badge>
            ) : null}
          </div>
        </div>

        {canManage ? (
          <div className="flex flex-wrap gap-2">
            {needsPublish ? (
              <ConfirmAction
                title={
                  event.status === "published"
                    ? "Publish changes?"
                    : "Publish this event?"
                }
                description={
                  event.status === "published"
                    ? "The public event page will switch to the current draft details and options. The previous published version is replaced."
                    : "The public event page goes live with the current details and options."
                }
                confirmLabel={publishLabel}
                onConfirm={handlePublish}
              >
                <Button>
                  <Send className="size-4" /> {publishLabel}
                </Button>
              </ConfirmAction>
            ) : null}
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
