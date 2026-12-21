/* eslint-disable */
/**
 * Generated `ComponentApi` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type { FunctionReference } from "convex/server";

/**
 * A utility for referencing a Convex component's exposed API.
 *
 * Useful when expecting a parameter like `components.myComponent`.
 * Usage:
 * ```ts
 * async function myFunction(ctx: QueryCtx, component: ComponentApi) {
 *   return ctx.runQuery(component.someFile.someQuery, { ...args });
 * }
 * ```
 */
export type ComponentApi<Name extends string | undefined = string | undefined> =
  {
    index: {
      countSeatsTaken: FunctionReference<
        "query",
        "internal",
        { eventId: string; optionKey: string },
        any,
        Name
      >;
      deleteEvent: FunctionReference<
        "mutation",
        "internal",
        { id: string },
        any,
        Name
      >;
      findAnyApplication: FunctionReference<
        "query",
        "internal",
        { eventId: string },
        any,
        Name
      >;
      findApplicationByEmail: FunctionReference<
        "query",
        "internal",
        { email: string; eventId: string },
        any,
        Name
      >;
      findApplicationByOption: FunctionReference<
        "query",
        "internal",
        { eventId: string; optionKey: string },
        any,
        Name
      >;
      findApplicationByPhone: FunctionReference<
        "query",
        "internal",
        { eventId: string; phone: string },
        any,
        Name
      >;
      getApplication: FunctionReference<
        "query",
        "internal",
        { id: string },
        any,
        Name
      >;
      getEvent: FunctionReference<
        "query",
        "internal",
        { id: string },
        any,
        Name
      >;
      getEventBySlug: FunctionReference<
        "query",
        "internal",
        { slug: string },
        any,
        Name
      >;
      insertApplication: FunctionReference<
        "mutation",
        "internal",
        {
          application: {
            answers: Record<string, string | boolean>;
            email?: string;
            eventId: string;
            name: string;
            optionKey: string;
            paymentStatus: "not_required" | "unpaid" | "paid" | "waived";
            phone: string;
            status: "new" | "chatted" | "confirmed" | "skipped" | "waitlisted";
            userTokenId?: string;
          };
        },
        any,
        Name
      >;
      insertEvent: FunctionReference<
        "mutation",
        "internal",
        {
          event: {
            applyDeadline: number;
            capacityPolicy: "allow" | "block" | "waitlist";
            description?: string;
            endsAt: number;
            instructorIds: Array<string>;
            kind: "course" | "meetup";
            layoutKey: string;
            mapUrl?: string;
            ogImageId?: string;
            options: Array<{
              capacity: number;
              fee: number;
              key: string;
              label: string;
            }>;
            publishedAt?: number;
            publishedSnapshot?: {
              applyDeadline: number;
              capacityPolicy: "allow" | "block" | "waitlist";
              description?: string;
              endsAt: number;
              instructorIds: Array<string>;
              kind: "course" | "meetup";
              layoutKey: string;
              mapUrl?: string;
              ogImageId?: string;
              options: Array<{
                capacity: number;
                fee: number;
                key: string;
                label: string;
              }>;
              reminderCopy?: { oneDay?: string; twoDays?: string };
              reminderHourLocal?: number;
              schemaKey: string;
              slug: string;
              startsAt: number;
              status: "draft" | "published" | "archived";
              timezone: string;
              title: string;
              venue: string;
            };
            publishedVersion?: number;
            reminderCopy?: { oneDay?: string; twoDays?: string };
            reminderHourLocal?: number;
            schemaKey: string;
            slug: string;
            startsAt: number;
            status: "draft" | "published" | "archived";
            timezone: string;
            title: string;
            venue: string;
          };
        },
        any,
        Name
      >;
      listApplicationsByEvent: FunctionReference<
        "query",
        "internal",
        { eventId: string },
        any,
        Name
      >;
      listEvents: FunctionReference<"query", "internal", {}, any, Name>;
      patchApplicationPayment: FunctionReference<
        "mutation",
        "internal",
        {
          id: string;
          paymentStatus: "not_required" | "unpaid" | "paid" | "waived";
        },
        any,
        Name
      >;
      patchApplicationStatus: FunctionReference<
        "mutation",
        "internal",
        {
          id: string;
          status: "new" | "chatted" | "confirmed" | "skipped" | "waitlisted";
        },
        any,
        Name
      >;
      patchEventStatus: FunctionReference<
        "mutation",
        "internal",
        { id: string; status: "draft" | "published" | "archived" },
        any,
        Name
      >;
      replaceEvent: FunctionReference<
        "mutation",
        "internal",
        {
          event: {
            applyDeadline: number;
            capacityPolicy: "allow" | "block" | "waitlist";
            description?: string;
            endsAt: number;
            instructorIds: Array<string>;
            kind: "course" | "meetup";
            layoutKey: string;
            mapUrl?: string;
            ogImageId?: string;
            options: Array<{
              capacity: number;
              fee: number;
              key: string;
              label: string;
            }>;
            publishedAt?: number;
            publishedSnapshot?: {
              applyDeadline: number;
              capacityPolicy: "allow" | "block" | "waitlist";
              description?: string;
              endsAt: number;
              instructorIds: Array<string>;
              kind: "course" | "meetup";
              layoutKey: string;
              mapUrl?: string;
              ogImageId?: string;
              options: Array<{
                capacity: number;
                fee: number;
                key: string;
                label: string;
              }>;
              reminderCopy?: { oneDay?: string; twoDays?: string };
              reminderHourLocal?: number;
              schemaKey: string;
              slug: string;
              startsAt: number;
              status: "draft" | "published" | "archived";
              timezone: string;
              title: string;
              venue: string;
            };
            publishedVersion?: number;
            reminderCopy?: { oneDay?: string; twoDays?: string };
            reminderHourLocal?: number;
            schemaKey: string;
            slug: string;
            startsAt: number;
            status: "draft" | "published" | "archived";
            timezone: string;
            title: string;
            venue: string;
          };
          id: string;
        },
        any,
        Name
      >;
    };
  };
