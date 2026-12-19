import { create } from "zustand";
import { toast } from "@/lib/toast";
import { persist, createJSONStorage } from "zustand/middleware";
import { http as axios } from "@/lib/http";

import {
  FAVORITES_STORAGE_VERSION,
  migrateFavoritesState,
  sanitizeFavoriteIds,
} from "@/lib/favorites-storage";

// Wishlist phase: «المفضلة» — product-level favorites.
//
// - Guest: product IDs live in browser localStorage on this device
//   (same zustand-persist pattern as the cart). Only IDs are stored;
//   product details/prices are always fetched fresh, so what the
//   customer sees on /favorites is current.
// - Signed-in: the account list in the database is the source of
//   truth (components/favorites-sync.tsx merges guest IDs into the
//   account on sign-in, then keeps this store mirroring the account).
// - `ownerId` records whose list `ids` currently is: null = guest
//   list, otherwise the Clerk user id. On sign-out the list is
//   cleared so one account's favorites never leak into the guest
//   list (or into the next account on a shared device).

interface FavoritesStore {
  ids: string[];
  ownerId: string | null;
  toggle: (productId: string) => void;
  /** Replace the list with the account's list (after fetch/merge). */
  setAccountList: (userId: string, ids: string[]) => void;
  /** Drop the account list back to an empty guest list (sign-out). */
  clearForSignOut: () => void;
  /** Remove IDs whose products no longer exist (deleted products). */
  prune: (existingIds: string[]) => void;
}

const useFavorites = create(
  persist<FavoritesStore>(
    (set, get) => ({
      ids: [],
      ownerId: null,

      toggle: (rawProductId: string) => {
        const productId = sanitizeFavoriteIds([rawProductId])[0];
        if (!productId) return;
        const ownerId = get().ownerId;
        const ids = sanitizeFavoriteIds(get().ids);
        const isSaved = ids.includes(productId);
        const previousIds = ids;

        // Optimistic update — heart + badge react instantly.
        set({
          ids: isSaved
            ? ids.filter((id) => id !== productId)
            : [productId, ...ids],
        });
        toast.success(
          isSaved ? "اتشالت من المفضلة" : "اتضافت للمفضلة"
        );

        // Guest list is local-only; the account list syncs to the API
        // with rollback if the request fails.
        if (!ownerId) return;

        const request = isSaved
          ? axios.delete("/api/favorites", { params: { productId } })
          : axios.post("/api/favorites", { productId });

        request.catch(() => {
          // Only roll back if the list still belongs to the same
          // account (a sign-out/account switch may have replaced it).
          if (get().ownerId === ownerId) {
            set({ ids: previousIds });
          }
          toast.error("حصلت مشكلة واحنا بنحدّث المفضلة. حاول مرة أخرى.");
        });
      },

      setAccountList: (userId: string, ids: string[]) =>
        set({
          ownerId: typeof userId === "string" && userId ? userId : null,
          ids: sanitizeFavoriteIds(ids),
        }),

      clearForSignOut: () => set({ ownerId: null, ids: [] }),

      prune: (existingIds: string[]) => {
        const keep = new Set(sanitizeFavoriteIds(existingIds));
        const ids = sanitizeFavoriteIds(get().ids);
        const pruned = ids.filter((id) => keep.has(id));
        if (pruned.length !== ids.length) set({ ids: pruned });
      },
    }),
    {
      name: "favorites-storage",
      storage: createJSONStorage(() => localStorage),
      version: FAVORITES_STORAGE_VERSION,
      migrate: (persisted, version) =>
        migrateFavoritesState(persisted, version) as FavoritesStore,
      // Same-version corrupted storage bypasses migrate — sanitize
      // ids/owner on every rehydrate so /favorites can never crash
      // on a stale shape.
      merge: (persisted, current) =>
        ({
          ...current,
          ...migrateFavoritesState(persisted, FAVORITES_STORAGE_VERSION),
        }) as FavoritesStore,
    }
  )
);

export default useFavorites;
