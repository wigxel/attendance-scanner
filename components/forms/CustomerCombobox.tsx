"use client";

import { useQuery } from "convex/react";
import { Check, ChevronsUpDown, UserCheck } from "lucide-react";
import React from "react";
import { AppSpinner } from "@/components/loader";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { api } from "@/convex/_generated/api";
import { cn } from "@/lib/utils";

export type CustomerOption = {
  userId: string;
  firstName: string;
  lastName: string;
  email?: string;
};

interface CustomerComboboxProps {
  value: string;
  onChange: (userId: string) => void;
  disabled?: boolean;
  readOnly?: boolean;
  /** Show the customer's email beside their name in the list. */
  showEmail?: boolean;
  /**
   * Open on these customers instead of the whole directory; the full list
   * appears once the user types a search.
   */
  recentCustomers?: CustomerOption[];
}

export function CustomerCombobox({
  value,
  onChange,
  disabled = false,
  readOnly = false,
  showEmail = true,
  recentCustomers,
}: CustomerComboboxProps) {
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState("");

  const preselectedUser = useQuery(
    api.myFunctions.getUserById,
    value ? { userId: value } : "skip",
  );

  const searching = search.trim().length > 0;
  const showingRecent = recentCustomers !== undefined && !searching;
  const customers = useQuery(
    api.myFunctions.getAllUsers,
    showingRecent
      ? "skip"
      : {
          paginationOpts: { numItems: 100, cursor: null },
          search: search || undefined,
        },
  );

  const visibleCustomers = showingRecent
    ? (recentCustomers ?? [])
    : customers?.page;

  const selectedName = React.useMemo(() => {
    if (preselectedUser) {
      return `${preselectedUser.firstName ?? ""} ${preselectedUser.lastName ?? ""}`.trim();
    }
    if (value && customers?.page) {
      const match = customers.page.find((u) => u.userId === value);
      if (match) return `${match.firstName} ${match.lastName}`;
    }
    return null;
  }, [preselectedUser, value, customers]);

  // A value that matches no customer in the database (e.g. a remembered one
  // who was deleted) cannot be resolved or submitted — drop it so the field
  // reads empty instead of failing the save later. Read-only callers own
  // their value, so they clear it themselves.
  const stale = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (readOnly || !value || preselectedUser !== null) return;
    if (stale.current === value) return;
    stale.current = value;
    onChange("");
  }, [readOnly, value, preselectedUser, onChange]);

  if (readOnly) {
    return (
      <Input
        value={selectedName ?? "Loading..."}
        disabled
        className="bg-background"
      />
    );
  }

  return (
    <div>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            aria-expanded={open}
            disabled={disabled}
            className="w-full justify-between font-normal"
          >
            {value && selectedName ? (
              <span className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-muted-foreground" />
                {selectedName}
              </span>
            ) : (
              <span className="text-muted-foreground">Select customer...</span>
            )}
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-(--radix-popover-trigger-width) p-0">
          <Command shouldFilter={false}>
            <CommandInput
              placeholder="Search customers..."
              value={search}
              onValueChange={setSearch}
            />
            <CommandList>
              <CommandEmpty>
                {showingRecent ? (
                  "No recent customers. Search to find one."
                ) : customers === undefined ? (
                  <span className="flex items-center justify-center gap-2">
                    <AppSpinner />
                    Loading...
                  </span>
                ) : (
                  "No customer found."
                )}
              </CommandEmpty>
              <CommandGroup heading={showingRecent ? "Recent" : undefined}>
                {visibleCustomers?.map((customer) => (
                  <CommandItem
                    key={customer.userId}
                    value={customer.userId}
                    onSelect={(currentValue) => {
                      onChange(currentValue);
                      setOpen(false);
                      setSearch("");
                    }}
                  >
                    <Check
                      className={cn(
                        "mr-2 h-4 w-4",
                        value === customer.userId ? "opacity-100" : "opacity-0",
                      )}
                    />
                    {customer.firstName} {customer.lastName}
                    {showEmail ? (
                      <span className="ml-auto text-xs text-muted-foreground">
                        {customer.email}
                      </span>
                    ) : null}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}
