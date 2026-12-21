/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import { OG_DESCRIPTION_MAX_LENGTH } from "../lib/events";
import { api, components } from "./_generated/api";
import aclSchema from "./components/acl/schema";
import type { Doc } from "./components/eventService/_generated/dataModel";
import eventsSchema from "./components/eventService/schema";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");
const aclModules = import.meta.glob("./components/acl/**/*.ts");
const eventsModules = import.meta.glob("./components/eventService/**/*.ts");

type Tester = ReturnType<typeof convexTest>;

const setup = () => {
  const t = convexTest(schema, modules);
  t.registerComponent("wigxel_acl", aclSchema, aclModules);
  t.registerComponent("eventService", eventsSchema, eventsModules);
  return t;
};

const getEventDoc = (t: Tester, id: string): Promise<Doc<"events"> | null> =>
  t.query(components.eventService.index.getEvent, {
    id,
  }) as Promise<Doc<"events"> | null>;

/** Seed the ACL component and make identity "admin-user" a super admin. */
const seedAdmin = async (t: Tester) => {
  await t.run(async (ctx) => {
    await ctx.runMutation(components.wigxel_acl.seed.seedRoles, {});
    await ctx.runMutation(components.wigxel_acl.seed.seedPermissions, {});
    await ctx.runMutation(components.wigxel_acl.seed.makeSuperAdmin, {
      identity: "admin-user",
    });
  });
  return t.withIdentity({ profile_id: "admin-user" });
};

/** Create + publish an event; most tests need it live to take applications. */
const createPublished = async (
  admin: ReturnType<Tester["withIdentity"]>,
  event: Omit<typeof baseEvent, "slug"> & { slug: string },
) => {
  const id = await admin.mutation(api.eventSignups.createEvent, { event });
  await admin.mutation(api.eventSignups.setEventStatus, {
    id,
    status: "published",
  });
  return id;
};

const OPEN_DEADLINE = new Date("2027-06-01T23:59:00+01:00").getTime();

const baseEvent = {
  slug: "ai-design-meetup",
  title: "AI Design Meetup",
  kind: "meetup" as const,
  startsAt: new Date("2027-06-12T18:00:00+01:00").getTime(),
  endsAt: new Date("2027-06-12T21:00:00+01:00").getTime(),
  timezone: "Africa/Lagos",
  venue: "InSpace HQ",
  applyDeadline: OPEN_DEADLINE,
  options: [
    { key: "onsite", label: "Onsite", capacity: 2, fee: 0 },
    { key: "online", label: "Online", capacity: 100, fee: 1000 },
  ],
  capacityPolicy: "block" as const,
  schemaKey: "meetup-generic",
  layoutKey: "meetup",
  instructorIds: [],
};

const applicant = {
  name: "Ada Wokoma",
  phone: "+2348030000000",
  email: "ada@example.com",
};

describe("eventSignups.applyToEvent", () => {
  it("auto-confirms meetup applications and starts courses at 'new'", async () => {
    const t = setup();
    const admin = await seedAdmin(t);
    await createPublished(admin, { ...baseEvent, kind: "meetup" as const });
    await createPublished(admin, {
      ...baseEvent,
      slug: "blender-course",
      kind: "course" as const,
      capacityPolicy: "allow" as const,
    });

    const meetup = await t.mutation(api.eventSignups.applyToEvent, {
      slug: "ai-design-meetup",
      optionKey: "onsite",
      ...applicant,
    });
    expect(meetup.status).toBe("confirmed");
    expect(meetup.waitlisted).toBe(false);

    const course = await t.mutation(api.eventSignups.applyToEvent, {
      slug: "blender-course",
      optionKey: "onsite",
      ...applicant,
    });
    expect(course.status).toBe("new");
  });

  it("rejects duplicate phone or email per event but not across events", async () => {
    const t = setup();
    const admin = await seedAdmin(t);
    await createPublished(admin, baseEvent);
    await createPublished(admin, { ...baseEvent, slug: "second-meetup" });

    await t.mutation(api.eventSignups.applyToEvent, {
      slug: "ai-design-meetup",
      optionKey: "onsite",
      ...applicant,
    });

    // Same phone, different name — still a duplicate.
    await expect(
      t.mutation(api.eventSignups.applyToEvent, {
        slug: "ai-design-meetup",
        optionKey: "onsite",
        ...applicant,
        name: "Someone Else",
      }),
    ).rejects.toThrow("already applied");

    // Same email with a different phone — duplicate too.
    await expect(
      t.mutation(api.eventSignups.applyToEvent, {
        slug: "ai-design-meetup",
        optionKey: "onsite",
        ...applicant,
        phone: "+2348030000001",
      }),
    ).rejects.toThrow("already applied");

    // A fresh person can apply to both events.
    for (const slug of ["ai-design-meetup", "second-meetup"]) {
      const result = await t.mutation(api.eventSignups.applyToEvent, {
        slug,
        optionKey: "onsite",
        ...applicant,
        phone: "+2348030000009",
        email: "new@example.com",
      });
      expect(result.status).toBe("confirmed");
    }
  });

  it("requires email for meetups but lets course applicants skip it", async () => {
    const t = setup();
    const admin = await seedAdmin(t);
    await createPublished(admin, baseEvent);
    await createPublished(admin, {
      ...baseEvent,
      slug: "blender-course",
      kind: "course" as const,
      capacityPolicy: "allow" as const,
    });

    await expect(
      t.mutation(api.eventSignups.applyToEvent, {
        slug: "ai-design-meetup",
        optionKey: "onsite",
        ...applicant,
        email: undefined,
      }),
    ).rejects.toThrow("Email is required");

    const courseApplicant = await t.mutation(api.eventSignups.applyToEvent, {
      slug: "blender-course",
      optionKey: "onsite",
      ...applicant,
      email: undefined,
    });
    expect(courseApplicant.status).toBe("new");
  });

  it("enforces the three capacity policies", async () => {
    const t = setup();
    const admin = await seedAdmin(t);
    await createPublished(admin, baseEvent); // block
    await createPublished(admin, {
      ...baseEvent,
      slug: "overbook-meetup",
      capacityPolicy: "allow" as const,
    });
    await createPublished(admin, {
      ...baseEvent,
      slug: "waitlist-meetup",
      capacityPolicy: "waitlist" as const,
    });

    // Fill the 2-seat onsite option on each event.
    for (const slug of [
      "ai-design-meetup",
      "overbook-meetup",
      "waitlist-meetup",
    ]) {
      for (const [i, phone] of ["+2348030000010", "+2348030000011"].entries()) {
        await t.mutation(api.eventSignups.applyToEvent, {
          slug,
          optionKey: "onsite",
          ...applicant,
          phone,
          email: `filler${i}@example.com`,
        });
      }
    }

    // block: turned away.
    await expect(
      t.mutation(api.eventSignups.applyToEvent, {
        slug: "ai-design-meetup",
        optionKey: "onsite",
        ...applicant,
        phone: "+2348030000012",
        email: "late@example.com",
      }),
    ).rejects.toThrow("option is full");

    // allow: overbooks.
    const overbooked = await t.mutation(api.eventSignups.applyToEvent, {
      slug: "overbook-meetup",
      optionKey: "onsite",
      ...applicant,
      phone: "+2348030000013",
      email: "overbook@example.com",
    });
    expect(overbooked.status).toBe("confirmed");

    // waitlist: accepted as waitlisted, and the seat is not held, so a
    // later applicant is waitlisted rather than the option staying "full".
    const waitlisted = await t.mutation(api.eventSignups.applyToEvent, {
      slug: "waitlist-meetup",
      optionKey: "onsite",
      ...applicant,
      phone: "+2348030000014",
      email: "waitlisted@example.com",
    });
    expect(waitlisted.status).toBe("waitlisted");
    expect(waitlisted.waitlisted).toBe(true);
  });

  it("defaults payment status from the option fee", async () => {
    const t = setup();
    const admin = await seedAdmin(t);
    const eventId = await admin.mutation(api.eventSignups.createEvent, {
      event: baseEvent,
    });
    await admin.mutation(api.eventSignups.setEventStatus, {
      id: eventId,
      status: "published",
    });

    await t.mutation(api.eventSignups.applyToEvent, {
      slug: baseEvent.slug,
      optionKey: "online", // fee 1000 → unpaid
      ...applicant,
      phone: "+2348030000020",
    });
    await t.mutation(api.eventSignups.applyToEvent, {
      slug: baseEvent.slug,
      optionKey: "onsite", // free → not_required
      ...applicant,
      phone: "+2348030000021",
      email: "free@example.com",
    });

    const rows = await admin.query(api.eventSignups.listEventApplications, {
      eventId,
    });
    const byOption = Object.fromEntries(
      rows.map((row) => [row.optionKey, row.paymentStatus]),
    );
    expect(byOption).toEqual({ online: "unpaid", onsite: "not_required" });
  });

  it("only published events take applications; archived blocks again", async () => {
    const t = setup();
    const admin = await seedAdmin(t);
    const eventId = await admin.mutation(api.eventSignups.createEvent, {
      event: baseEvent,
    });

    // Draft: invisible and closed.
    expect(
      await t.query(api.eventSignups.getPublishedEvent, {
        slug: baseEvent.slug,
      }),
    ).toBeNull();
    await expect(
      t.mutation(api.eventSignups.applyToEvent, {
        slug: baseEvent.slug,
        optionKey: "onsite",
        ...applicant,
      }),
    ).rejects.toThrow("not open for applications");

    await admin.mutation(api.eventSignups.setEventStatus, {
      id: eventId,
      status: "published",
    });
    expect(
      (
        await t.query(api.eventSignups.getPublishedEvent, {
          slug: baseEvent.slug,
        })
      )?.title,
    ).toBe(baseEvent.title);

    const result = await t.mutation(api.eventSignups.applyToEvent, {
      slug: baseEvent.slug,
      optionKey: "onsite",
      ...applicant,
    });
    expect(result.status).toBe("confirmed");

    await admin.mutation(api.eventSignups.setEventStatus, {
      id: eventId,
      status: "archived",
    });
    expect(
      await t.query(api.eventSignups.getPublishedEvent, {
        slug: baseEvent.slug,
      }),
    ).toBeNull();
    await expect(
      t.mutation(api.eventSignups.applyToEvent, {
        slug: baseEvent.slug,
        optionKey: "onsite",
        ...applicant,
        phone: "+2348030000030",
        email: "late@example.com",
      }),
    ).rejects.toThrow("not open for applications");
  });

  it("locks the slug once published", async () => {
    const t = setup();
    const admin = await seedAdmin(t);
    const eventId = await admin.mutation(api.eventSignups.createEvent, {
      event: baseEvent,
    });
    await admin.mutation(api.eventSignups.setEventStatus, {
      id: eventId,
      status: "published",
    });

    const current = (await admin.query(api.eventSignups.getPublishedEvent, {
      slug: baseEvent.slug,
    })) as Doc<"events">;
    const {
      _id: _ignored,
      _creationTime: _alsoIgnored,
      ...eventFields
    } = current;
    await expect(
      admin.mutation(api.eventSignups.updateEvent, {
        id: eventId,
        event: { ...eventFields, slug: "renamed-meetup" },
      }),
    ).rejects.toThrow("locked");

    // Editing anything but the slug is fine.
    await admin.mutation(api.eventSignups.updateEvent, {
      id: eventId,
      event: { ...eventFields, title: "AI Design Meetup, January" },
    });
  });

  it("rejects course-only statuses on meetups", async () => {
    const t = setup();
    const admin = await seedAdmin(t);
    const eventId = await admin.mutation(api.eventSignups.createEvent, {
      event: baseEvent,
    });
    await admin.mutation(api.eventSignups.setEventStatus, {
      id: eventId,
      status: "published",
    });
    await t.mutation(api.eventSignups.applyToEvent, {
      slug: baseEvent.slug,
      optionKey: "onsite",
      ...applicant,
    });
    const rows = await admin.query(api.eventSignups.listEventApplications, {
      eventId,
    });
    expect(rows).toHaveLength(1);

    await expect(
      admin.mutation(api.eventSignups.setApplicationStatus, {
        id: rows[0]?._id,
        status: "chatted" as const,
      }),
    ).rejects.toThrow("not valid for this event");

    await admin.mutation(api.eventSignups.setApplicationStatus, {
      id: rows[0]?._id,
      status: "confirmed" as const,
    });
  });
});

async function registerWithRole(
  t: Tester,
  admin: ReturnType<Tester["withIdentity"]>,
  identity: string,
  roleName: string,
) {
  const roles = await admin.query(components.wigxel_acl.roles.getRoles, {
    callerId: "admin-user",
  });
  const role = roles.find((entry: { name: string }) => entry.name === roleName);
  if (!role) throw new Error(`Role ${roleName} not seeded`);
  await admin.mutation(components.wigxel_acl.identities.registerIdentity, {
    callerId: "admin-user",
    identity,
    roleId: role._id,
  });
  return t.withIdentity({ profile_id: identity });
}

describe("eventSignups access and lifecycle", () => {
  it("lets instructors read only their assigned events and rosters", async () => {
    const t = setup();
    const admin = await seedAdmin(t);
    await t.mutation(components.wigxel_acl.seed.seedEventRoles, {});
    const instructor = await registerWithRole(
      t,
      admin,
      "instructor-1",
      "instructor",
    );

    const assignedId = await createPublished(admin, {
      ...baseEvent,
      slug: "assigned-meetup",
      instructorIds: ["instructor-1"],
    });
    await createPublished(admin, { ...baseEvent, slug: "other-meetup" });
    await t.mutation(api.eventSignups.applyToEvent, {
      slug: "assigned-meetup",
      optionKey: "onsite",
      ...applicant,
    });

    const visible = await instructor.query(api.eventSignups.listEvents, {});
    expect(visible).toHaveLength(1);
    expect(visible[0]?._id).toBe(assignedId);

    const roster = await instructor.query(
      api.eventSignups.listEventApplications,
      { eventId: assignedId },
    );
    expect(roster).toHaveLength(1);

    const other = (await admin.query(api.eventSignups.listEvents, {})).find(
      (event: Doc<"events">) => event.slug === "other-meetup",
    );
    if (!other) throw new Error("other event missing");
    await expect(
      instructor.query(api.eventSignups.listEventApplications, {
        eventId: other._id,
      }),
    ).rejects.toThrow("not an instructor");

    await expect(
      instructor.mutation(api.eventSignups.setApplicationStatus, {
        id: roster[0]?._id,
        status: "confirmed" as const,
      }),
    ).rejects.toThrow("events:review");
    await expect(
      instructor.mutation(api.eventSignups.setPaymentStatus, {
        id: roster[0]?._id,
        paymentStatus: "paid" as const,
      }),
    ).rejects.toThrow("events:review");
    await expect(
      instructor.mutation(api.eventSignups.createEvent, {
        event: { ...baseEvent, slug: "instructor-event" },
      }),
    ).rejects.toThrow("events:manage");
  });

  it("lets a backfilled manager review but not manage events", async () => {
    const t = setup();
    const admin = await seedAdmin(t);
    await admin.mutation(components.wigxel_acl.roles.createRole, {
      callerId: "admin-user",
      name: "manager",
      description: "Manager",
      privileges: ["inventory:manage"],
    });
    await t.mutation(components.wigxel_acl.seed.seedEventRoles, {});
    const manager = await registerWithRole(t, admin, "manager-1", "manager");

    const eventId = await createPublished(admin, baseEvent);
    await createPublished(admin, { ...baseEvent, slug: "manager-other" });
    await t.mutation(api.eventSignups.applyToEvent, {
      slug: baseEvent.slug,
      optionKey: "onsite",
      ...applicant,
    });
    const allEvents = await manager.query(api.eventSignups.listEvents, {});
    expect(allEvents).toHaveLength(2);
    const rows = await manager.query(api.eventSignups.listEventApplications, {
      eventId,
    });
    expect(rows).toHaveLength(1);
    await manager.mutation(api.eventSignups.setApplicationStatus, {
      id: rows[0]?._id,
      status: "confirmed" as const,
    });
    await manager.mutation(api.eventSignups.setPaymentStatus, {
      id: rows[0]?._id,
      paymentStatus: "paid" as const,
    });
    await expect(
      manager.mutation(api.eventSignups.createEvent, {
        event: { ...baseEvent, slug: "manager-event" },
      }),
    ).rejects.toThrow("events:manage");
  });

  it("deletes empty events but blocks deletion once applications exist", async () => {
    const t = setup();
    const admin = await seedAdmin(t);
    const emptyId = await admin.mutation(api.eventSignups.createEvent, {
      event: baseEvent,
    });
    await admin.mutation(api.eventSignups.deleteEvent, { id: emptyId });
    expect(
      await admin.query(api.eventSignups.getPublishedEvent, {
        slug: baseEvent.slug,
      }),
    ).toBeNull();

    const usedId = await createPublished(admin, baseEvent);
    await t.mutation(api.eventSignups.applyToEvent, {
      slug: baseEvent.slug,
      optionKey: "onsite",
      ...applicant,
    });
    await expect(
      admin.mutation(api.eventSignups.deleteEvent, { id: usedId }),
    ).rejects.toThrow("Cannot delete an event that has applications");
  });

  it("lists only instructor-role users for assignment", async () => {
    const t = setup();
    const admin = await seedAdmin(t);
    await t.run(async (ctx) => {
      await ctx.db.insert("profile", {
        id: "instructor-1",
        firstName: "Ada",
        lastName: "Instructor",
        email: "ada@example.com",
        occupation: "None",
      });
    });
    await t.mutation(components.wigxel_acl.seed.seedEventRoles, {});
    await registerWithRole(t, admin, "instructor-1", "instructor");

    const rows = await admin.query(api.eventSignups.listInstructors, {});
    expect(rows).toEqual([
      { id: "instructor-1", name: "Ada Instructor", email: "ada@example.com" },
    ]);

    const instructor = t.withIdentity({ profile_id: "instructor-1" });
    await expect(
      instructor.query(api.eventSignups.listInstructors, {}),
    ).rejects.toThrow("events:manage");
  });
});

describe("eventSignups form boundaries", () => {
  it("rejects out-of-range event fields", async () => {
    const t = setup();
    const admin = await seedAdmin(t);
    const long = (length: number) => "a".repeat(length);

    await expect(
      admin.mutation(api.eventSignups.createEvent, {
        event: { ...baseEvent, title: long(81) },
      }),
    ).rejects.toThrow("Title must be");
    await expect(
      admin.mutation(api.eventSignups.createEvent, {
        event: { ...baseEvent, title: "Valid title", venue: long(121) },
      }),
    ).rejects.toThrow("Venue must be");
    await expect(
      admin.mutation(api.eventSignups.createEvent, {
        event: {
          ...baseEvent,
          title: "Valid title",
          options: [{ key: "On site", label: "Onsite", capacity: 10, fee: 0 }],
        },
      }),
    ).rejects.toThrow("lowercase letters");
    await expect(
      admin.mutation(api.eventSignups.createEvent, {
        event: {
          ...baseEvent,
          title: "Valid title",
          options: [
            { key: "general", label: "General", capacity: 10, fee: 0 },
            { key: "general", label: "Duplicate", capacity: 5, fee: 0 },
          ],
        },
      }),
    ).rejects.toThrow("unique");
    await expect(
      admin.mutation(api.eventSignups.createEvent, {
        event: {
          ...baseEvent,
          title: "Valid title",
          options: [{ key: "general", label: "General", capacity: 0, fee: 0 }],
        },
      }),
    ).rejects.toThrow("capacity");
    await expect(
      admin.mutation(api.eventSignups.createEvent, {
        event: {
          ...baseEvent,
          title: "Valid title",
          reminderCopy: { twoDays: long(281) },
        },
      }),
    ).rejects.toThrow("Reminder copy");
  });

  it("guards publish dates and locks kind and slug after first publish", async () => {
    const t = setup();
    const admin = await seedAdmin(t);

    const badDateId = await admin.mutation(api.eventSignups.createEvent, {
      event: {
        ...baseEvent,
        slug: "past-event",
        startsAt: Date.now() - 60_000,
        endsAt: Date.now() + 60_000,
        applyDeadline: Date.now() - 1_000,
      },
    });
    await expect(
      admin.mutation(api.eventSignups.setEventStatus, {
        id: badDateId,
        status: "published",
      }),
    ).rejects.toThrow("start must be in the future");

    const deadlineId = await admin.mutation(api.eventSignups.createEvent, {
      event: {
        ...baseEvent,
        slug: "late-deadline",
        applyDeadline: baseEvent.startsAt + 60_000,
      },
    });
    await expect(
      admin.mutation(api.eventSignups.setEventStatus, {
        id: deadlineId,
        status: "published",
      }),
    ).rejects.toThrow("on or before the start date");

    const publishedId = await createPublished(admin, {
      ...baseEvent,
      slug: "locked-event",
    });
    const current = await getEventDoc(t, publishedId);
    if (!current) throw new Error("event missing");
    const {
      _id: _ignored,
      _creationTime: _alsoIgnored,
      publishedSnapshot: _snapshot,
      publishedVersion: _version,
      publishedAt: _publishedAt,
      ...content
    } = current;
    await expect(
      admin.mutation(api.eventSignups.updateEvent, {
        id: publishedId,
        event: { ...content, slug: "renamed" },
      }),
    ).rejects.toThrow("Slug is locked");
    await expect(
      admin.mutation(api.eventSignups.updateEvent, {
        id: publishedId,
        event: { ...content, kind: "course" as const },
      }),
    ).rejects.toThrow("Kind is locked");
  });
});

describe("eventSignups published snapshots", () => {
  it("keeps the published snapshot until republished and bumps version", async () => {
    const t = setup();
    const admin = await seedAdmin(t);
    const eventId = await createPublished(admin, baseEvent);

    const first = await admin.query(api.eventSignups.getPublishedEvent, {
      slug: baseEvent.slug,
    });
    expect(first?.title).toBe(baseEvent.title);
    expect(first?.status).toBe("published");

    const current = await getEventDoc(t, eventId);
    if (!current) throw new Error("event missing");
    const {
      _id: _ignored,
      _creationTime: _alsoIgnored,
      publishedSnapshot: _snapshot,
      publishedVersion: _version,
      publishedAt: _publishedAt,
      ...content
    } = current;
    await admin.mutation(api.eventSignups.updateEvent, {
      id: eventId,
      event: { ...content, title: "Updated title" },
    });

    const stillPublished = await admin.query(
      api.eventSignups.getPublishedEvent,
      { slug: baseEvent.slug },
    );
    expect(stillPublished?.title).toBe(baseEvent.title);

    const draftRow = (await admin.query(api.eventSignups.listEvents, {})).find(
      (event: { _id: string }) => String(event._id) === String(eventId),
    );
    expect(draftRow?.title).toBe("Updated title");
    expect(draftRow?.hasUnpublishedChanges).toBe(true);
    expect(draftRow?.publishedVersion).toBe(1);

    await admin.mutation(api.eventSignups.setEventStatus, {
      id: eventId,
      status: "published",
    });

    const republished = await admin.query(api.eventSignups.getPublishedEvent, {
      slug: baseEvent.slug,
    });
    expect(republished?.title).toBe("Updated title");
    const publishedRow = (
      await admin.query(api.eventSignups.listEvents, {})
    ).find((event: { _id: string }) => String(event._id) === String(eventId));
    expect(publishedRow?.publishedVersion).toBe(2);
    expect(publishedRow?.hasUnpublishedChanges).toBe(false);
  });

  it("takes applications against the published snapshot, not draft edits", async () => {
    const t = setup();
    const admin = await seedAdmin(t);
    const eventId = await createPublished(admin, baseEvent);

    const current = await getEventDoc(t, eventId);
    if (!current) throw new Error("event missing");
    const {
      _id: _ignored,
      _creationTime: _alsoIgnored,
      publishedSnapshot: _snapshot,
      publishedVersion: _version,
      publishedAt: _publishedAt,
      ...content
    } = current;
    await admin.mutation(api.eventSignups.updateEvent, {
      id: eventId,
      event: {
        ...content,
        options: content.options.filter((option) => option.key !== "online"),
      },
    });

    const application = await t.mutation(api.eventSignups.applyToEvent, {
      slug: baseEvent.slug,
      optionKey: "onsite",
      ...applicant,
    });
    expect(application.status).toBe("confirmed");

    await admin.mutation(api.eventSignups.setEventStatus, {
      id: eventId,
      status: "published",
    });
    await expect(
      t.mutation(api.eventSignups.applyToEvent, {
        slug: baseEvent.slug,
        optionKey: "online",
        name: "Someone New",
        phone: "+2348030000001",
        email: "new@example.com",
      }),
    ).rejects.toThrow("valid attendance option");

    // Removing/re-keying an option with applications is blocked on publish.
    await admin.mutation(api.eventSignups.updateEvent, {
      id: eventId,
      event: {
        ...content,
        options: content.options.filter((option) => option.key !== "onsite"),
      },
    });
    await expect(
      admin.mutation(api.eventSignups.setEventStatus, {
        id: eventId,
        status: "published",
      }),
    ).rejects.toThrow("applications already use it");
  });
});

describe("eventSignups description", () => {
  it("rejects descriptions longer than the OG cap", async () => {
    const t = setup();
    const admin = await seedAdmin(t);
    const tooLong = "a".repeat(OG_DESCRIPTION_MAX_LENGTH + 1);
    await expect(
      admin.mutation(api.eventSignups.createEvent, {
        event: { ...baseEvent, description: tooLong },
      }),
    ).rejects.toThrow(`${OG_DESCRIPTION_MAX_LENGTH} characters or fewer`);

    const eventId = await admin.mutation(api.eventSignups.createEvent, {
      event: {
        ...baseEvent,
        description: "a".repeat(OG_DESCRIPTION_MAX_LENGTH),
      },
    });
    const saved = await getEventDoc(t, eventId);
    expect(saved?.description).toHaveLength(OG_DESCRIPTION_MAX_LENGTH);
  });
});

describe("eventSignups OG images", () => {
  it("rejects events that end before they start", async () => {
    const t = setup();
    const admin = await seedAdmin(t);
    await expect(
      admin.mutation(api.eventSignups.createEvent, {
        event: { ...baseEvent, endsAt: baseEvent.startsAt - 1 },
      }),
    ).rejects.toThrow("End date must be after start date.");
  });

  it("issues OG upload urls to managers only", async () => {
    const t = setup();
    const admin = await seedAdmin(t);
    const uploadUrl = await admin.mutation(
      api.eventSignups.generateOgImageUploadUrl,
      {},
    );
    expect(typeof uploadUrl).toBe("string");
    expect(uploadUrl.length).toBeGreaterThan(0);

    await t.mutation(components.wigxel_acl.seed.seedEventRoles, {});
    const instructor = await registerWithRole(
      t,
      admin,
      "instructor-1",
      "instructor",
    );
    await expect(
      instructor.mutation(api.eventSignups.generateOgImageUploadUrl, {}),
    ).rejects.toThrow("events:manage");
  });

  it("validates uploaded image files and replaces the old one", async () => {
    const t = setup();
    const admin = await seedAdmin(t);
    const firstId = await t.run((ctx) =>
      ctx.storage.store(new Blob(["a"], { type: "image/png" })),
    );
    const missingId = await t.run(async (ctx) => {
      const id = await ctx.storage.store(
        new Blob(["hello"], { type: "text/plain" }),
      );
      await ctx.storage.delete(id);
      return id;
    });

    await expect(
      admin.mutation(api.eventSignups.createEvent, {
        event: { ...baseEvent, ogImageId: missingId },
      }),
    ).rejects.toThrow("not found");

    const eventId = await admin.mutation(api.eventSignups.createEvent, {
      event: { ...baseEvent, ogImageId: firstId },
    });
    const previewUrl = await admin.query(api.eventSignups.getOgImageUrl, {
      storageId: firstId,
    });
    expect(typeof previewUrl).toBe("string");

    const current = await getEventDoc(t, eventId);
    if (!current) throw new Error("created event missing");
    const { _id: _ignored, _creationTime: _alsoIgnored, ...fields } = current;

    const secondId = await t.run((ctx) =>
      ctx.storage.store(new Blob(["b"], { type: "image/jpeg" })),
    );
    await admin.mutation(api.eventSignups.updateEvent, {
      id: eventId,
      event: { ...fields, ogImageId: secondId },
    });

    const updated = await getEventDoc(t, eventId);
    expect(updated?.ogImageId).toBe(secondId);
    const oldMetadata = await t.run((ctx) =>
      ctx.db.system.get("_storage", firstId),
    );
    expect(oldMetadata).toBeNull();
  });
});
