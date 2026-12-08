import { create } from "zustand";
import { toast } from "react-hot-toast";
import { persist, createJSONStorage } from "zustand/middleware";

import { Product } from "@/types";

export interface CartItem extends Product {
  quantity: number;
  totalPrice?: number;
}

interface CartStore {
  items: CartItem[];
  addItem: (data: Product) => void;
  removeItem: (data: Product) => void;
  removeAll: (data: Product) => void;
  removeAllCart: () => void;
}

const useCart = create(
  persist<CartStore>(
    (set, get) => ({
      items: [],
      addItem: (data: Product) => {
        const currentItems = get().items;

        // Phase 1: a cart line is one (product, size, color) combination.
        const existingItem = currentItems.findIndex(
          (item) =>
            item.id === data.id &&
            item.size === data.size &&
            (item.color || "") === (data.color || "")
        );

        // Phase 1: never let the cart hold more than the variant's stock
        // (legacy products without variants carry no stock cap).
        if (data.stock !== undefined) {
          const alreadyInCart =
            existingItem !== -1 ? currentItems[existingItem].quantity : 0;
          if (data.stock <= 0 || alreadyInCart >= data.stock) {
            toast.error("This combination is out of stock.");
            return;
          }
        }

        if (existingItem !== -1) {
          const updatedItems = [...currentItems];
          updatedItems[existingItem].quantity += 1;

          updatedItems[existingItem].totalPrice =
            updatedItems[existingItem].quantity *
            (data.finalPrice && data.finalPrice > 0
              ? data.finalPrice
              : +data.price);

          set({ items: updatedItems });
          toast.success("Item added to cart.");
        } else {
          set({
            items: [
              ...currentItems,
              {
                ...data,
                quantity: 1,
                totalPrice:
                  data.finalPrice && data.finalPrice > 0
                    ? data.finalPrice
                    : +data.price,
              },
            ],
          });
          toast.success("Item added to cart.");
        }
      },
      removeItem: (data: Product) => {
        const currentItems = get().items;
        const existingItemIndex = currentItems.findIndex(
          (item) =>
            item.id === data.id &&
            item.size === data.size &&
            (item.color || "") === (data.color || "")
        );

        if (existingItemIndex !== -1) {
          const updatedItems = [...currentItems];
          if (updatedItems[existingItemIndex].quantity > 1) {
            updatedItems[existingItemIndex].quantity -= 1;
            updatedItems[existingItemIndex].totalPrice =
              updatedItems[existingItemIndex].quantity *
              (data.finalPrice && data.finalPrice > 0
                ? data.finalPrice
                : +data.price);
          } else {
            updatedItems.splice(existingItemIndex, 1);
          }
          set({ items: updatedItems });
          toast.success("Item removed from cart.");
        }
      },
      removeAll: (data: Product) => {
        const currentItems = get().items;
        const remainingItems = currentItems.filter(
          (item) =>
            !(
              item.id === data.id &&
              item.size === data.size &&
              (item.color || "") === (data.color || "")
            )
        );
        set({ items: remainingItems });
        toast.success("Item removed from cart.");
      },
      removeAllCart: () => {
        set({ items: [] });
      },
    }),
    {
      name: "cart-storage",
      storage: createJSONStorage(() => localStorage),
    }
  )
);

export default useCart;
