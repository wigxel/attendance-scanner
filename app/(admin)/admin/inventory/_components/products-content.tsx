"use client";

import { useMutation, usePaginatedQuery, useQuery } from "convex/react";
import { Plus } from "lucide-react";
import { useCallback, useDeferredValue, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  EmptyStateContent,
  EmptyStateDescription,
  EmptyStateTitle,
} from "@/components/empty-state";
import { MovementFormDialog } from "@/components/inventory/movement-form-dialog";
import { ProductFormDialog } from "@/components/inventory/product-form-dialog";
import { StdTable } from "@/components/std-table";
import { useTableFilters } from "@/components/std-table/filters";
import { Button } from "@/components/ui/button";
import { createConfirmAction } from "@/components/ui/confirm-action";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import type { Doc } from "@/convex/components/inventory/_generated/dataModel";
import { track } from "@/lib/analytics";
import { getErrorMessage } from "@/lib/error.helpers";
import {
  createProductColumns,
  type ProductRow,
  statusFilterOptions,
} from "./product-columns";

type Product = Doc<"products">;

const PAGE_SIZE = 50;

const ConfirmArchiveProduct = createConfirmAction<ProductRow>({
  title: (product) => `Archive "${product.name}"?`,
  description: "It stays in the catalogue but is hidden from picking.",
  confirmLabel: "Archive",
});

export function ProductsContent() {
  const [search, setSearch] = useState("");
  const debouncedSearch = useDeferredValue(search);
  const filters = useTableFilters({
    status: { options: statusFilterOptions, queryKey: "products_status" },
  });
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [movementTarget, setMovementTarget] = useState<ProductRow | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<ProductRow | null>(null);

  // No filter picked means Active — the old toggle-off view. "Archived" shows
  // only archived rows; there is deliberately no mixed view.
  const showArchived = filters.status.value === "archived";

  const {
    results: products,
    status,
    loadMore,
  } = usePaginatedQuery(
    api.inventory.listProducts,
    {
      search: debouncedSearch.trim() || undefined,
      active: !showArchived,
    },
    { initialNumItems: PAGE_SIZE },
  );
  const units = useQuery(api.inventory.listUnits, { includeArchived: true });
  const archiveProduct = useMutation(api.inventory.archiveProduct);
  const restoreProduct = useMutation(api.inventory.restoreProduct);

  const openCreate = useCallback(() => {
    setEditing(null);
    setIsFormOpen(true);
  }, []);

  const openEdit = useCallback((product: ProductRow) => {
    setEditing(product);
    setIsFormOpen(true);
  }, []);

  const openMovement = useCallback((product: ProductRow) => {
    setMovementTarget(product);
  }, []);

  const handleArchive = useCallback(
    async (product: ProductRow) => {
      try {
        await archiveProduct({ productId: product._id });
        track("inventory_product_archived", { product_id: product._id });
        toast.success("Product archived");
      } catch (error) {
        toast.error("Could not archive product", {
          description: getErrorMessage(error),
        });
      }
    },
    [archiveProduct],
  );

  const handleRestore = useCallback(
    async (product: ProductRow) => {
      try {
        await restoreProduct({ productId: product._id });
        track("inventory_product_restored", { product_id: product._id });
        toast.success("Product restored");
      } catch (error) {
        toast.error("Could not restore product", {
          description: getErrorMessage(error),
        });
      }
    },
    [restoreProduct],
  );

  const columns = useMemo(
    () =>
      createProductColumns({
        onEdit: openEdit,
        onArchive: (product) => setArchiveTarget(product),
        onRestore: handleRestore,
        onRecordMovement: openMovement,
      }),
    [openEdit, handleRestore, openMovement],
  );

  if (status === "LoadingFirstPage" || units === undefined) {
    return <Skeleton className="h-[60svh] w-full" />;
  }

  const unitNames = new Map(units.map((unit) => [unit._id, unit.name]));
  const rows: ProductRow[] = products.map((product) => ({
    ...product,
    baseUnitName: unitNames.get(product.baseUnitId) ?? "Unknown unit",
  }));

  const movementDialogTarget = movementTarget
    ? {
        productId: movementTarget._id,
        name: movementTarget.name,
        baseUnitName: movementTarget.baseUnitName,
      }
    : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-medium text-foreground">Catalogue</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Products you stock. Quantities come from stock changes, not this
            list.
          </p>
        </div>

        <div className="flex items-center gap-4">
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            New product
          </Button>
        </div>
      </div>

      <StdTable.Root
        columns={columns}
        data={rows}
        searchTerm={debouncedSearch}
        onSearchChange={setSearch}
        isLoading={status === "LoadingMore"}
        hasMore={status === "CanLoadMore" || status === "LoadingMore"}
        onLoadMore={() => loadMore(PAGE_SIZE)}
        meta={filters}
      >
        <StdTable.Card>
          <StdTable.Header>
            <StdTable.SearchInput placeholder="Search by name or SKU..." />
            <StdTable.ColumnSelector />
          </StdTable.Header>

          <StdTable.CardBody
            emptyState={
              <EmptyStateContent>
                <EmptyStateTitle>No products yet</EmptyStateTitle>
                <EmptyStateDescription>
                  Add a product to start picking it on stock changes later.
                </EmptyStateDescription>
              </EmptyStateContent>
            }
          />

          <StdTable.Footer>
            <StdTable.LoadMore />
          </StdTable.Footer>
        </StdTable.Card>
      </StdTable.Root>

      <ProductFormDialog
        open={isFormOpen}
        onOpenChange={setIsFormOpen}
        product={editing}
      />

      <MovementFormDialog
        open={movementTarget !== null}
        onOpenChange={(open) => {
          if (!open) setMovementTarget(null);
        }}
        target={movementDialogTarget}
      />

      <ConfirmArchiveProduct
        item={archiveTarget}
        open={archiveTarget !== null}
        onOpenChange={(open) => {
          if (!open) setArchiveTarget(null);
        }}
        onConfirm={handleArchive}
      />
    </div>
  );
}
