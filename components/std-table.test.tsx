// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { StdTable } from "@/components/std-table";

afterEach(cleanup);

const products = Array.from({ length: 25 }, (_, i) => ({
  _id: String(i),
  name: `Product ${i}`,
}));

const columns = [{ header: "Name", accessorKey: "name" }];

function table(rows: typeof products, pageSize?: number) {
  return (
    <StdTable.Root
      columns={columns}
      data={rows}
      searchTerm=""
      onSearchChange={() => {}}
      pageSize={pageSize}
    >
      <StdTable.Card>
        <StdTable.Header>
          <StdTable.SearchInput placeholder="Search" />
        </StdTable.Header>
        <StdTable.CardBody />
        <StdTable.Footer>
          <StdTable.Pagination />
        </StdTable.Footer>
      </StdTable.Card>
    </StdTable.Root>
  );
}

function names() {
  return screen.queryAllByText(/Product \d+/).map((el) => el.textContent);
}

describe("StdTable", () => {
  it("moves to the next page", async () => {
    render(table(products, 10));
    expect(names()).toHaveLength(10);

    await userEvent.click(screen.getByText("Next"));

    expect(names()).toContain("Product 10");
    expect(names()).not.toContain("Product 0");
  });

  it("renders rows from a later server page", () => {
    const { rerender } = render(table(products.slice(0, 10)));
    expect(names()).toHaveLength(10);

    rerender(table(products));

    expect(names()).toHaveLength(25);
  });
});
