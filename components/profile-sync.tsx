"use client";

import { useEffect, useRef } from "react";
import { useUser } from "@clerk/nextjs";
import axios from "axios";

import useDeliveryDetails from "@/hooks/use-delivery-details";
import {
  isValidDeliveryDetails,
  normalizeDeliveryDetails,
  type DeliveryDetails,
} from "@/lib/delivery-details";

// Saved-address phase: keeps the delivery-details store in step with
// the Clerk session (mounted once in the storefront layout, renders
// nothing) — same pattern as components/favorites-sync.tsx.
//
// - Sign-in/register with guest details on this device and NO saved
//   account details: the guest details migrate into the account.
// - Account already has details: the account wins and replaces the
//   local copy.
// - Local details belonging to a DIFFERENT account (shared device):
//   discarded, never migrated into the new account.
// - Sign-out: account details are cleared back to an empty guest
//   slot so name/phone/address never leak between people.
// - API failure: the local copy stays as-is (degraded, not broken)
//   and sync retries on the next session change/reload.

async function fetchOrMigrateProfile(
  guestDetails: DeliveryDetails | null
): Promise<DeliveryDetails | null> {
  const { data } = await axios.get("/api/profile");
  const accountProfile: unknown = data?.profile ?? null;

  if (isValidDeliveryDetails(accountProfile)) {
    return normalizeDeliveryDetails(accountProfile);
  }

  if (guestDetails && isValidDeliveryDetails(guestDetails)) {
    const { data: saved } = await axios.put("/api/profile", guestDetails);
    return isValidDeliveryDetails(saved?.profile)
      ? normalizeDeliveryDetails(saved.profile)
      : guestDetails;
  }

  return null;
}

const ProfileSync = () => {
  const { isLoaded, isSignedIn, user } = useUser();
  const handledFor = useRef<string | null>(null);

  useEffect(() => {
    if (!isLoaded) return;

    const store = useDeliveryDetails.getState();

    if (!isSignedIn || !user?.id) {
      handledFor.current = "guest";
      if (store.ownerId !== null) store.clearForSignOut();
      return;
    }

    const userId = user.id;
    if (handledFor.current === userId) return;
    handledFor.current = userId;

    const guestDetails = store.ownerId === null ? store.details : null;

    fetchOrMigrateProfile(guestDetails)
      .then((accountDetails) => {
        // The session may have changed while the request was in
        // flight; only apply if this account is still the handler.
        if (handledFor.current === userId) {
          useDeliveryDetails
            .getState()
            .setAccountDetails(userId, accountDetails);
        }
      })
      .catch(() => {
        // Allow a retry on the next session change/reload.
        if (handledFor.current === userId) handledFor.current = null;
      });
  }, [isLoaded, isSignedIn, user?.id]);

  return null;
};

export default ProfileSync;
