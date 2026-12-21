"use client";

import { useMutation, useQuery } from "convex/react";
import {
  Archive,
  ChevronDown,
  Copy,
  EyeOff,
  Pencil,
  RotateCcw,
  Send,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import {
  EmptyStateContent,
  EmptyStateDescription,
  EmptyStateTitle,
} from "@/components/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/ui/confirm-action";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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

type StatusAction = {
  status: "draft" | "published" | "archived";
  title: string;
  description: string;
  confirmLabel: string;
  successMessage: string;
};

export default function EventDetailPage() {
  const router = useRouter();
  const params = useParams<{ eventId: string }>();
  const eventId = params.eventId;
  const events = useQuery(api.eventSignups.listEvents, {});
  const deleteEvent = useMutation(api.eventSignups.deleteEvent);
  const setEventStatus = useMutation(api.eventSignups.setEventStatus);
  const { valid: canManage } = usePrivilege(EVENT_PRIVILEGES.manage);
  const { valid: canReview } = usePrivilege(EVENT_PRIVILEGES.review);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [statusAction, setStatusAction] = useState<StatusAction | null>(null);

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

  const handleStatusAction = async () => {
    if (!statusAction) return;
    const action = statusAction;
    try {
      await setEventStatus({ id: event._id, status: action.status });
      toast.success(action.successMessage);
    } catch (error) {
      toast.error("Could not update event", {
        description: getErrorMessage(error),
      });
    }
    setStatusAction(null);
  };

  const copyPublicLink = async () => {
    const url = `${window.location.origin}/events/${event.slug}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Public link copied", { description: url });
    } catch (error) {
      toast.error("Could not copy link", {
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
    <div className="space-y-6 py-4 md:py-8">
      <div className="flex flex-wrap items-start justify-between gap-4 px-6">
        <div className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight">{event.title}</h1>
          <div className="flex flex-wrap items-center gap-2">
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
          <div className="flex items-center">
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
                <Button className="rounded-r-none">
                  <Send className="size-4" /> {publishLabel}
                </Button>
              </ConfirmAction>
            ) : (
              <Button asChild className="rounded-r-none">
                <Link href={`/admin/events/${event._id}/edit`}>
                  <Pencil className="size-4" /> Edit event
                </Link>
              </Button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  className="rounded-l-none px-2"
                  aria-label="More event actions"
                >
                  <ChevronDown className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {needsPublish ? (
                  <DropdownMenuItem asChild>
                    <Link href={`/admin/events/${event._id}/edit`}>
                      <Pencil className="size-4" /> Edit event
                    </Link>
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuItem
                  disabled={event.status !== "published"}
                  onSelect={copyPublicLink}
                >
                  <Copy className="size-4" /> Copy public link
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {event.status !== "archived" ? (
                  <DropdownMenuItem
                    onSelect={() =>
                      setStatusAction({
                        status: "archived",
                        title: "Archive this event?",
                        description:
                          "It will be hidden from the public page and stop taking applications. Applications and rosters stay accessible.",
                        confirmLabel: "Archive",
                        successMessage: "Event archived",
                      })
                    }
                  >
                    <Archive className="size-4" /> Archive event
                  </DropdownMenuItem>
                ) : null}
                {event.status === "published" ? (
                  <DropdownMenuItem
                    onSelect={() =>
                      setStatusAction({
                        status: "draft",
                        title: "Unpublish this event?",
                        description:
                          "The public page will be hidden until you publish again. The published snapshot is kept.",
                        confirmLabel: "Unpublish",
                        successMessage: "Event unpublished",
                      })
                    }
                  >
                    <EyeOff className="size-4" /> Unpublish
                  </DropdownMenuItem>
                ) : null}
                {event.status === "archived" ? (
                  <>
                    <DropdownMenuItem
                      onSelect={() =>
                        setStatusAction({
                          status: "draft",
                          title: "Move to draft?",
                          description:
                            "It stays hidden from the public page; edit it and publish when ready.",
                          confirmLabel: "Move to draft",
                          successMessage: "Event moved to draft",
                        })
                      }
                    >
                      <EyeOff className="size-4" /> Move to draft
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() =>
                        setStatusAction({
                          status: "published",
                          title: "Republish this event?",
                          description:
                            "The public page goes live again with the current details if they pass publish checks.",
                          confirmLabel: "Republish",
                          successMessage: "Event republished",
                        })
                      }
                    >
                      <RotateCcw className="size-4" /> Republish event
                    </DropdownMenuItem>
                  </>
                ) : null}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  onSelect={() => setDeleteOpen(true)}
                >
                  <Trash2 className="size-4" /> Delete event
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <ConfirmAction
              open={deleteOpen}
              onOpenChange={setDeleteOpen}
              title="Delete this event?"
              description="This permanently removes the event. Events with applications cannot be deleted — archive those instead."
              confirmLabel="Delete"
              onConfirm={handleDelete}
            />
            <ConfirmAction
              open={statusAction !== null}
              onOpenChange={(open) => !open && setStatusAction(null)}
              title={statusAction?.title ?? ""}
              description={statusAction?.description ?? ""}
              confirmLabel={statusAction?.confirmLabel}
              onConfirm={handleStatusAction}
            />
          </div>
        ) : null}
      </div>

      <ApplicationsPanel event={event} canReview={Boolean(canReview)} />
    </div>
  );
}
