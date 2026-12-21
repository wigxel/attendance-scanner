// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { createEventColumns } from "@/app/(admin)/admin/events/_components/event-columns";
import { StdTable } from "@/components/std-table";

const event = {
  _id: "e1",
  _creationTime: 1,
  slug: "demo",
  title: "Demo Event",
  kind: "meetup",
  status: "draft",
  startsAt: 1,
  endsAt: 2,
  timezone: "Africa/Lagos",
  venue: "HQ",
  applyDeadline: 3,
  options: [],
  capacityPolicy: "block",
  schemaKey: "meetup-generic",
  layoutKey: "meetup",
  instructorIds: [],
  hasUnpublishedChanges: true,
};

afterEach(cleanup);

describe("events table column visibility", () => {
  it("hides a column from the Columns dropdown", async () => {
    const user = userEvent.setup();
    render(
      <StdTable.Root
        columns={createEventColumns(true)}
        data={[event as never]}
        pageSize={10}
      >
        <StdTable.Card>
          <StdTable.Header>
            <StdTable.ColumnSelector />
          </StdTable.Header>
          <StdTable.CardBody />
        </StdTable.Card>
      </StdTable.Root>,
    );
    expect(screen.getByText("Venue")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /Columns/i }));
    const item = await screen.findByRole("menuitemcheckbox", {
      name: /Venue/i,
    });
    await user.click(item);
    expect(screen.queryByText("Venue")).toBeNull();
  });
});
