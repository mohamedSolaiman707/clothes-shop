import { create } from "zustand";
import { toast } from "@/lib/toast";
import { persist, createJSONStorage } from "zustand/middleware";

import { Product } from "@/types";
import useTasteProfile from "@/hooks/use-taste-profile";
import { cartFingerprint, shouldRotateCheckoutKey } from "@/lib/resilience";
import {
  CART_STORAGE_VERSION,
  migrateCartState,
  sanitizeCartLine,
} from "@/lib/cart-storage";

export interface CartItem extends Product {
  quantity: number;
  totalPrice?: number;
}

interface CartStore {
  items: CartItem[];
  // Checkout COD phase: chosen shipping governorate, persisted with the
  // cart so it survives navigation and is carried into /checkout.
  governorate: string;
  checkoutAttempt: { key: string; fingerprint: string; uncertain: boolean } | null;
  ensureCheckoutAttempt: () => string;
  markCheckoutUncertain: (uncertain: boolean) => void;
  setGovernorate: (governorate: string) => void;
  /** Arabic notice when persisted-cart sanitize dropped lines. */
  sanitizedNotice: string | null;
  clearSanitizedNotice: () => void;
  // Design phase: optional quantity (defaults to 1 = the original
  // behavior for every existing caller, e.g. the cart page +/- buttons).
  // Checkout COD phase: showToast=false for in-cart quantity changes —
  // bumping quantity there must not claim «تمت الإضافة إلى السلة».
  addItem: (
    data: Product,
    quantity?: number,
    options?: { showToast?: boolean }
  ) => void;
  removeItem: (data: Product, options?: { showToast?: boolean }) => void;
  removeAll: (data: Product) => void;
  removeAllCart: () => void;
}

const useCart = create(
  persist<CartStore>(
    (set, get) => ({
      items: [], governorate: "", checkoutAttempt: null,
      ensureCheckoutAttempt: () => { const fingerprint=cartFingerprint(get().items); const saved=get().checkoutAttempt; if(!shouldRotateCheckoutKey(saved,fingerprint)) return saved!.key; const key=typeof crypto!=="undefined"&&"randomUUID" in crypto?crypto.randomUUID():`checkout-${Date.now()}-${Math.random().toString(36).slice(2,14)}`; set({checkoutAttempt:{key,fingerprint,uncertain:false}}); return key; },
      markCheckoutUncertain: (uncertain:boolean)=>{const a=get().checkoutAttempt; if(a)set({checkoutAttempt:{...a,uncertain}});},
      sanitizedNotice: null,
      clearSanitizedNotice: () => set({ sanitizedNotice: null }),
      setGovernorate: (governorate: string) => set({ governorate }),
      addItem: (
        data: Product,
        quantity: number = 1,
        options?: { showToast?: boolean }
      ) => {
        // ZOMA-ready guard: a missing/adult/imageless product can
        // never enter the cart (it would only be dropped on reload).
        const cleanData = data
          ? (sanitizeCartLine({ ...data, quantity: 1 }) as unknown as Product | null)
          : null;
        if (!cleanData) {
          toast.error("المنتج ده مش متاح في متجر ZOMA دلوقتي.");
          return;
        }
        const currentItems = get().items;
        const wanted = Math.max(1, Math.floor(quantity) || 1);

        // Phase 1: a cart line is one (product, size, color) combination.
        const existingItem = currentItems.findIndex(
          (item) =>
            item.id === cleanData.id &&
            item.size === cleanData.size &&
            (item.color || "") === (cleanData.color || "")
        );

        // Phase 1: never let the cart hold more than the variant's stock
        // (legacy products without variants carry no stock cap).
        // Design phase: when a quantity is requested, clamp it to the
        // remaining stock instead of adding a single piece.
        let addQuantity = wanted;
        if (cleanData.stock !== undefined) {
          const alreadyInCart =
            existingItem !== -1 ? currentItems[existingItem].quantity : 0;
          if (cleanData.stock <= 0 || alreadyInCart >= cleanData.stock) {
            toast.error("نفدت كمية هذه التركيبة.");
            return;
          }
          addQuantity = Math.min(wanted, cleanData.stock - alreadyInCart);
        }

        if (existingItem !== -1) {
          const updatedItems = [...currentItems];
          updatedItems[existingItem].quantity += addQuantity;

          updatedItems[existingItem].totalPrice =
            updatedItems[existingItem].quantity *
            (cleanData.finalPrice && cleanData.finalPrice > 0
              ? cleanData.finalPrice
              : +cleanData.price);

          set({ items: updatedItems, checkoutAttempt: null });
          if (options?.showToast !== false) {
            toast.success("تمت الإضافة إلى السلة.");
          }
        } else {
          set({ checkoutAttempt: null,
            items: [
              ...currentItems,
              {
                ...cleanData,
                quantity: addQuantity,
                totalPrice:
                  addQuantity *
                  (cleanData.finalPrice && cleanData.finalPrice > 0
                    ? cleanData.finalPrice
                    : +cleanData.price),
              },
            ],
          });
          if (options?.showToast !== false) {
            toast.success("تمت الإضافة إلى السلة.");
          }
          // Smart package 2: a new cart line is a strong taste signal
          // (on-device only). Quantity bumps of an existing line and
          // silent restores (showToast=false) do not re-teach taste.
          if (options?.showToast !== false) {
            useTasteProfile
              .getState()
              .record(cleanData, "cart", { size: cleanData.size, color: cleanData.color });
          }
        }
      },
      removeItem: (data: Product, options?: { showToast?: boolean }) => {
        if (!data?.id) return;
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
          set({ items: updatedItems, checkoutAttempt: null });
          if (options?.showToast !== false) {
            toast.success("تمت الإزالة من السلة.");
          }
        }
      },
      removeAll: (data: Product) => {
        if (!data?.id) return;
        const currentItems = get().items;
        const remainingItems = currentItems.filter(
          (item) =>
            !(
              item.id === data.id &&
              item.size === data.size &&
              (item.color || "") === (data.color || "")
            )
        );
        set({ items: remainingItems, checkoutAttempt: null });
        toast.success("تمت الإزالة من السلة.");
      },
      removeAllCart: () => {
        set({ items: [], checkoutAttempt: null });
      },
    }),
    {
      name: "cart-storage",
      storage: createJSONStorage(() => localStorage),
      // Hardening Group C: versioned persistence — old shapes are
      // migrated, unknown/newer shapes ignored safely (empty cart).
      version: CART_STORAGE_VERSION,
      migrate: (persisted, version) =>
        migrateCartState(persisted, version) as CartStore,
      // Zustand only calls migrate on a version change. Same-version
      // corrupted/stale storage (deleted adult lines saved by an older
      // build at this version) bypassed sanitize and crashed /cart,
      // so sanitize on EVERY rehydrate merge too.
      merge: (persisted, current) =>
        ({
          ...current,
          ...migrateCartState(persisted, CART_STORAGE_VERSION),
        }) as CartStore,
    }
  )
);

export default useCart;
