"use client";

import { useEffect, useRef } from "react";
import { useAuthState } from "@/providers/clerk-gate";
import { http as axios } from "@/lib/http";

import useFavorites from "@/hooks/use-favorites";

// Wishlist phase: keeps the favorites store in step with the Clerk
// session (mounted once in the storefront layout, renders nothing).
//
// - Sign-in/register with guest favorites on this device: they merge
//   into the account (server dedupes + drops deleted products), then
//   the account list replaces the local one.
// - Sign-in where the local list belongs to a DIFFERENT account
//   (shared device): it is discarded, never merged into the new
//   account, and replaced with this account's list.
// - Sign-out: the account list is cleared back to an empty guest
//   list so favorites never leak between people on one device.
// - API failure: the local list stays visible as-is (degraded, not
//   broken) and sync retries on the next session change/reload.

async function fetchAccountIds(guestIds: string[]): Promise<string[]> {
  if (guestIds.length > 0) {
    try {
      const { data } = await axios.post("/api/favorites", {
        productIds: guestIds,
      });
      return Array.isArray(data?.productIds) ? data.productIds : [];
    } catch (error: any) {
      // 404 = every guest favorite pointed at a deleted product;
      // fall through to a plain fetch of the account list.
      if (error?.response?.status !== 404) throw error;
    }
  }
  const { data } = await axios.get("/api/favorites");
  return Array.isArray(data?.productIds) ? data.productIds : [];
}

const FavoritesSync = () => {
  const { isLoaded, isSignedIn, userId } = useAuthState();
  const handledFor = useRef<string | null>(null);

  useEffect(() => {
    if (!isLoaded) return;

    const store = useFavorites.getState();

    if (!isSignedIn || !userId) {
      handledFor.current = "guest";
      if (store.ownerId !== null) store.clearForSignOut();
      return;
    }

    const accountUserId = userId;
    if (handledFor.current === accountUserId) return;
    handledFor.current = accountUserId;

    const guestIds = store.ownerId === null ? store.ids : [];

    fetchAccountIds(guestIds)
      .then((accountIds) => {
        // The session may have changed while the request was in
        // flight; only apply if this account is still the handler.
        if (handledFor.current === accountUserId) {
          useFavorites.getState().setAccountList(accountUserId, accountIds);
        }
      })
      .catch(() => {
        // Allow a retry on the next session change/reload.
        if (handledFor.current === accountUserId) handledFor.current = null;
      });
  }, [isLoaded, isSignedIn, userId]);

  return null;
};

export default FavoritesSync;
