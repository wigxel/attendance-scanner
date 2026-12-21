"use client";

import { useMutation, useQuery } from "convex/react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  EventForm,
  type EventPayload,
  eventToFormValues,
} from "@/components/events/event-form";
import { RoleHasCSR } from "@/components/RoleHasCSR";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import { getErrorMessage } from "@/lib/error.helpers";
import { EVENT_PRIVILEGES } from "@/lib/events";

function EditEventContent() {
  const router = useRouter();
  const params = useParams<{ eventId: string }>();
  const eventId = params.eventId;
  const events = useQuery(api.eventSignups.listEvents, {});
  const updateEvent = useMutation(api.eventSignups.updateEvent);
  const loadedEvent = events?.find((row) => String(row._id) === eventId);
  const applications = useQuery(
    api.eventSignups.listEventApplications,
    loadedEvent ? { eventId: loadedEvent._id } : "skip",
  );

  if (events === undefined || applications === undefined) {
    return <Skeleton className="h-[60svh] w-full" />;
  }

  const event = events.find((row) => String(row._id) === eventId);
  if (!event) {
    return <p className="text-sm text-muted-foreground">Event not found.</p>;
  }
  const lockedOptionKeys = Array.from(
    new Set(applications.map((application) => application.optionKey)),
  );

  const handleSubmit = async (payload: EventPayload) => {
    try {
      await updateEvent({ id: event._id, event: payload });
      toast.success("Event updated");
      router.push(`/admin/events/${event._id}`);
    } catch (error) {
      toast.error("Could not update event", {
        description: getErrorMessage(error),
      });
    }
  };

  return (
    <EventForm
      key={event._id}
      initialFormData={eventToFormValues(event)}
      slugLocked
      kindLocked={event.publishedVersion !== undefined}
      lockedOptionKeys={lockedOptionKeys}
      onSubmit={handleSubmit}
      onCancel={() => router.push(`/admin/events/${event._id}`)}
    />
  );
}

export default function EditEventPage() {
  return (
    <div className="space-y-6 py-4 md:py-8">
      <div className="px-6">
        <h1 className="text-2xl font-bold tracking-tight">Edit event</h1>
        <p className="text-sm text-muted-foreground">
          Update details, options, reminders and instructors.
        </p>
      </div>

      <RoleHasCSR
        privileges={[EVENT_PRIVILEGES.manage]}
        fallback={
          <p className="text-sm text-muted-foreground">
            You do not have permission to manage events.
          </p>
        }
      >
        <EditEventContent />
      </RoleHasCSR>
    </div>
  );
}
