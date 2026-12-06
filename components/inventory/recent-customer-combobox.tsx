"use client";

import { useQuery } from "convex/react";
import { CustomerCombobox } from "@/components/forms/CustomerCombobox";
import { api } from "@/convex/_generated/api";

type RecentCustomerComboboxProps = {
  value: string;
  onChange: (userId: string) => void;
};

/**
 * Customer picker for the till: the five people the shop sold to last, with
 * the full directory a search away.
 */
export function RecentCustomerCombobox({
  value,
  onChange,
}: RecentCustomerComboboxProps) {
  const recent = useQuery(api.inventory.recentSaleCustomers, {});

  return (
    <CustomerCombobox
      value={value}
      onChange={onChange}
      showEmail={false}
      recentCustomers={(recent ?? []).map((customer) => ({
        userId: customer.customerId,
        firstName: customer.firstName,
        lastName: customer.lastName,
      }))}
    />
  );
}
