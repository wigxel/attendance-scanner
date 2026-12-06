"use client";

import { useMutation } from "convex/react";
import { toast } from "sonner";
import {
  ProductForm,
  type ProductFormValues,
  productFormDefaultState,
} from "@/components/forms/ProductForm";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { api } from "@/convex/_generated/api";
import type { Doc } from "@/convex/components/inventory/_generated/dataModel";
import { useTrackOpen } from "@/hooks/useTrackOpen";
import { track } from "@/lib/analytics";
import { getErrorMessage } from "@/lib/error.helpers";

type Product = Doc<"products">;

export type CreatedProduct = {
  productId: string;
  name: string;
  baseUnitId: string;
  costPriceKobo: number;
};

type ProductFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product?: Product | null;
  onCreated?: (product: CreatedProduct) => void;
};

function toNaira(kobo: number | undefined) {
  return kobo === undefined ? "" : String(kobo / 100);
}

function toKobo(values: ProductFormValues) {
  return {
    costPriceKobo: Math.round(Number(values.costPriceNaira || 0) * 100),
    sellPriceKobo:
      values.sellPriceNaira === ""
        ? undefined
        : Math.round(Number(values.sellPriceNaira) * 100),
  };
}

export function ProductFormDialog({
  open,
  onOpenChange,
  product,
  onCreated,
}: ProductFormDialogProps) {
  const createProduct = useMutation(api.inventory.createProduct);
  const updateProduct = useMutation(api.inventory.updateProduct);
  useTrackOpen("inventory_product_form_opened", open, {
    mode: product ? "edit" : "create",
    product_id: product?._id,
  });

  const initialFormData: ProductFormValues | undefined = product
    ? {
        ...productFormDefaultState,
        name: product.name,
        sku: product.sku ?? "",
        baseUnitId: product.baseUnitId,
        reorderLevel: product.reorderLevel,
        costPriceNaira: String(product.costPriceKobo / 100),
        sellPriceNaira: toNaira(product.sellPriceKobo),
      }
    : undefined;

  const handleSubmit = async (values: ProductFormValues) => {
    const money = toKobo(values);

    try {
      if (product) {
        await updateProduct({
          productId: product._id,
          name: values.name,
          sku: values.sku,
          baseUnitId: values.baseUnitId,
          reorderLevel: values.reorderLevel,
          ...money,
        });
        track("inventory_product_updated", { product_id: product._id });
        toast.success("Product updated");
      } else {
        const productId = await createProduct({
          name: values.name,
          sku: values.sku,
          baseUnitId: values.baseUnitId,
          reorderLevel: values.reorderLevel,
          ...money,
        });
        track("inventory_product_created", { product_id: productId });
        onCreated?.({
          productId,
          name: values.name,
          baseUnitId: values.baseUnitId,
          costPriceKobo: money.costPriceKobo,
        });
        toast.success("Product created");
      }
      onOpenChange(false);
    } catch (error) {
      toast.error("Could not save product", {
        description: getErrorMessage(error),
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{product ? "Edit product" : "New product"}</DialogTitle>
          <DialogDescription>
            A product is catalogue identity only. Stock changes are recorded
            later.
          </DialogDescription>
        </DialogHeader>

        <ProductForm
          key={product?._id ?? "new"}
          initialFormData={initialFormData}
          onSubmit={handleSubmit}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
