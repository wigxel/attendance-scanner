// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { useMutation, useQuery } from "convex/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Receivable, SaleSummary } from "@/convex/inventory";

vi.mock("convex/react", () => ({
  useQuery: vi.fn(),
  useMutation: vi.fn(),
}));
vi.mock("@/hooks/usePrivilege", () => ({
  usePrivilege: () => ({ valid: true }),
}));
vi.mock("@/hooks/useTrackOpen", () => ({
  useTrackOpen: () => {},
}));
vi.mock("@/lib/analytics", () => ({
  track: () => {},
}));

import { CustomerDebtSheet } from "./customer-debt-sheet";

const mockedQuery = vi.mocked(useQuery);
const mockedMutation = vi.mocked(useMutation);

const customer: Receivable = {
  customerId: "customer-1",
  customerName: "Ada",
  totalOwedKobo: 100_000,
  overdueKobo: 0,
  daysOverdue: 0,
} as unknown as Receivable;

/** Only the fields the sheet reads; the rest is opaque. */
function unpaidSale(id: string, occurredAt: string): SaleSummary {
  return {
    _id: id,
    _creationTime: 0,
    occurredAt,
    dueDate: null,
    status: "unpaid",
    totalKobo: 50_000,
    outstandingKobo: 50_000,
    payments: [
      {
        _id: `${id}-p1`,
        _creationTime: 0,
        saleId: id,
        amountKobo: 10_000,
        paidAt: occurredAt,
        channel: "cash",
        kind: "payment",
        reversesId: null,
        createdBy: "profile-1",
        recordedByName: "Teller",
      },
    ],
  } as unknown as SaleSummary;
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("CustomerDebtSheet", () => {
  it("shows one sales table and exactly one Payments section for 2+ unpaid sales", () => {
    mockedQuery.mockReturnValue([
      unpaidSale("sale-1", "2026-11-01T10:00:00Z"),
      unpaidSale("sale-2", "2026-12-01T10:00:00Z"),
    ] as never);
    mockedMutation.mockReturnValue({} as never);

    const { queryAllByText } = render(
      <CustomerDebtSheet customer={customer} onOpenChange={() => {}} />,
    );

    // One flattened payments section, not one per sale.
    expect(queryAllByText("Payments")).toHaveLength(1);
    // The sales table headers appear once, not repeated per sale.
    expect(queryAllByText("Due date")).toHaveLength(1);
    expect(queryAllByText("Balance due (₦)")).toHaveLength(1);
    // Both sales' money rows land in the shared ledger: each sale date shows
    // in the sales table and again as the ledger's "Sale" column label.
    expect(queryAllByText("1 Nov 2026")).toHaveLength(2);
    expect(queryAllByText("1 Dec 2026")).toHaveLength(2);
    expect(queryAllByText("Teller")).toHaveLength(2);
  });
});
