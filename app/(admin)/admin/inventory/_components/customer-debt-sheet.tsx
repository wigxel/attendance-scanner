"use client";

import { useMutation, useQuery } from "convex/react";
import { format, parseISO } from "date-fns";
import { useState } from "react";
import { toast } from "sonner";
import { PaymentHistorySection } from "@/components/inventory/payment-history-section";
import { RecordPaymentDialog } from "@/components/inventory/record-payment-dialog";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { DataList } from "@/components/ui/data-list";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { api } from "@/convex/_generated/api";
import type { Receivable, SaleSummary } from "@/convex/inventory";
import { usePrivilege } from "@/hooks/usePrivilege";
import { useTrackOpen } from "@/hooks/useTrackOpen";
import { track } from "@/lib/analytics";
import { formatKobo, formatKoboPlain } from "@/lib/currency.helpers";
import { getErrorMessage } from "@/lib/error.helpers";
import { SaleStatusBadge } from "./sale-columns";

type DebtSheetProps = {
  customer: Receivable | null;
  onOpenChange: (open: boolean) => void;
};

export function CustomerDebtSheet({ customer, onOpenChange }: DebtSheetProps) {
  const customerId = customer?.customerId ?? "";
  const sales = useQuery(
    api.inventory.customerDebt,
    customerId ? { customerId } : "skip",
  );
  const writeOffSale = useMutation(api.inventory.writeOffSale);
  const reverseSalePayment = useMutation(api.inventory.reverseSalePayment);
  const { valid: canManage } = usePrivilege("inventory:manage");

  // The dialog is bound to one sale at a time; the row's trigger opens it.
  const [paymentSale, setPaymentSale] = useState<SaleSummary | null>(null);
  useTrackOpen("inventory_customer_debt_viewed", customer !== null, {
    customer_id: customerId || undefined,
  });

  const handleWriteOff = async (sale: SaleSummary) => {
    try {
      await writeOffSale({
        saleId: sale._id,
        amountKobo: sale.outstandingKobo,
      });
      track("inventory_sale_written_off", {
        sale_id: sale._id,
        amount_kobo: sale.outstandingKobo,
        customer_id: customerId || undefined,
      });
      toast.success("Balance written off");
    } catch (error) {
      toast.error("Could not write off balance", {
        description: getErrorMessage(error),
      });
    }
  };

  const handleReverse = async (paymentId: string) => {
    try {
      await reverseSalePayment({ paymentId });
      track("inventory_sale_payment_reversed", {
        payment_id: paymentId,
        customer_id: customerId || undefined,
      });
      toast.success("Payment reversed");
    } catch (error) {
      toast.error("Could not reverse payment", {
        description: getErrorMessage(error),
      });
    }
  };

  // One flattened money log across all the customer's unpaid sales; each row
  // is labelled with its sale's date so payments stay attributable.
  const unpaid = sales ?? [];
  const allPayments = unpaid.flatMap((sale) => sale.payments);
  const saleLabels = Object.fromEntries(
    unpaid.map((sale) => [
      sale._id,
      format(new Date(sale.occurredAt), "d MMM yyyy"),
    ]),
  );

  return (
    <>
      <Sheet
        open={customer !== null}
        onOpenChange={(open) => {
          if (!open) setPaymentSale(null);
          onOpenChange(open);
        }}
      >
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>Customer debt</SheetTitle>
            <SheetDescription className="max-w-[40ch]">
              Everything this customer still owes, sale by sale.
            </SheetDescription>
          </SheetHeader>

          <div className="space-y-6 px-4 pb-8">
            {customer ? (
              <>
                <DataList>
                  <DataList.Item label="Customer">
                    {customer.customerName ?? "Deleted customer"}
                  </DataList.Item>

                  <DataList.Item label="Total owed" className="tabular-nums">
                    {formatKobo(customer.totalOwedKobo)}
                  </DataList.Item>

                  <DataList.Item label="Overdue" className="tabular-nums">
                    {customer.overdueKobo > 0
                      ? `${formatKobo(customer.overdueKobo)} · ${customer.daysOverdue} ${customer.daysOverdue === 1 ? "day" : "days"} late`
                      : "—"}
                  </DataList.Item>
                </DataList>

                <div className="rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead>Due date</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">
                          Balance due (₦)
                        </TableHead>
                        <TableHead className="text-right">Total (₦)</TableHead>
                        <TableHead />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(sales ?? []).map((sale) => (
                        <TableRow key={sale._id}>
                          <TableCell className="whitespace-nowrap">
                            {new Date(sale.occurredAt).toLocaleDateString(
                              "en-NG",
                              {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              },
                            )}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            {sale.dueDate
                              ? format(parseISO(sale.dueDate), "d MMM yyyy")
                              : "—"}
                          </TableCell>
                          <TableCell>
                            <SaleStatusBadge status={sale.status} />
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatKoboPlain(sale.outstandingKobo)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatKoboPlain(sale.totalKobo)}
                          </TableCell>
                          <TableCell>
                            <div className="flex justify-end gap-1">
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                onClick={() => setPaymentSale(sale)}
                              >
                                Record
                              </Button>
                              {canManage ? (
                                <ConfirmAction
                                  title={`Write off ${formatKobo(sale.outstandingKobo)}?`}
                                  description="That money stops counting as owed."
                                  confirmLabel="Write off"
                                  onConfirm={() => handleWriteOff(sale)}
                                >
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="xs"
                                  >
                                    Write off
                                  </Button>
                                </ConfirmAction>
                              ) : null}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                <Separator />
              </>
            ) : null}

            <div className="space-y-6">
              {sales === undefined ? (
                <Skeleton className="h-[40svh] w-full" />
              ) : sales.length === 0 ? (
                <p className="text-sm text-muted-foreground">All settled up.</p>
              ) : (
                <PaymentHistorySection
                  payments={allPayments}
                  canManage={canManage}
                  onReverse={handleReverse}
                  saleLabels={saleLabels}
                />
              )}
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {paymentSale ? (
        <RecordPaymentDialog
          open
          onOpenChange={(open) => {
            if (!open) setPaymentSale(null);
          }}
          saleId={paymentSale._id}
          outstandingKobo={paymentSale.outstandingKobo}
          saleOccurredAt={paymentSale.occurredAt}
        />
      ) : null}
    </>
  );
}
