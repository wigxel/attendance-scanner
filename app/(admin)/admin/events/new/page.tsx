"use client";

import { useMutation } from "convex/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { EventForm, type EventPayload } from "@/components/events/event-form";
import { RoleHasCSR } from "@/components/RoleHasCSR";
import { Button } from "@/components/ui/button";
import { api } from "@/convex/_generated/api";
import { getErrorMessage } from "@/lib/error.helpers";
import { EVENT_PRIVILEGES } from "@/lib/events";

function NewEventContent() {
  const router = useRouter();
  const createEvent = useMutation(api.eventSignups.createEvent);

  const handleSubmit = async (payload: EventPayload) => {
    try {
      const id = await createEvent({ event: payload });
      toast.success("Event created");
      router.push(`/admin/events/${id}`);
    } catch (error) {
      toast.error("Could not create event", {
        description: getErrorMessage(error),
      });
    }
  };

  return (
    <EventForm
      submitLabel="Create event"
      onCancel={() => router.push("/admin/events")}
      onSubmit={handleSubmit}
    />
  );
}

export default function NewEventPage() {
  return (
    <div className="space-y-6 p-4 md:p-8">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">New event</h1>
          <p className="text-sm text-muted-foreground">
            Draft events stay hidden from the public page until published.
          </p>
        </div>
        <Button variant="outline" asChild>
          <Link href="/admin/events">Back to events</Link>
        </Button>
      </div>
      <RoleHasCSR
        privileges={[EVENT_PRIVILEGES.manage]}
        fallback={
          <p className="text-sm text-muted-foreground">
            You do not have permission to manage events.
          </p>
        }
      >
        <NewEventContent />
      </RoleHasCSR>
    </div>
  );
}
