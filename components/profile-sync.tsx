"use client";

import { useEffect, useRef } from "react";
import { useAuthState } from "@/providers/clerk-gate";
import { http as axios } from "@/lib/http";

import useDeliveryDetails from "@/hooks/use-delivery-details";
import useFitProfile from "@/hooks/use-fit-profile";
import { isValidFitProfile, type FitProfile } from "@/lib/fit-engine";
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

// Fit Engine phase: same migration for the saved fit profile — guest
// profile moves into an empty account on sign-in, account wins when
// present, sign-out clears it (body data never leaks between people).
async function fetchOrMigrateFitProfile(
  guestProfile: FitProfile | null
): Promise<FitProfile | null> {
  const { data } = await axios.get("/api/fit-profile");
  if (isValidFitProfile(data?.profile)) return data.profile as FitProfile;
  if (guestProfile && isValidFitProfile(guestProfile)) {
    const { data: saved } = await axios.put("/api/fit-profile", guestProfile);
    return isValidFitProfile(saved?.profile)
      ? (saved.profile as FitProfile)
      : guestProfile;
  }
  return null;
}

const ProfileSync = () => {
  const { isLoaded, isSignedIn, userId } = useAuthState();
  const handledFor = useRef<string | null>(null);

  useEffect(() => {
    if (!isLoaded) return;

    const store = useDeliveryDetails.getState();

    if (!isSignedIn || !userId) {
      handledFor.current = "guest";
      if (store.ownerId !== null) store.clearForSignOut();
      const fitStore = useFitProfile.getState();
      if (fitStore.ownerId !== null) fitStore.clearForSignOut();
      return;
    }

    const accountUserId = userId;
    if (handledFor.current === accountUserId) return;
    handledFor.current = accountUserId;

    const guestDetails = store.ownerId === null ? store.details : null;

    const fitStore = useFitProfile.getState();
    const guestFitProfile =
      fitStore.ownerId === null && isValidFitProfile(fitStore.profile)
        ? fitStore.profile
        : null;
    fetchOrMigrateFitProfile(guestFitProfile)
      .then((accountFitProfile) => {
        if (handledFor.current === accountUserId) {
          useFitProfile
            .getState()
            .setAccountProfile(accountUserId, accountFitProfile);
        }
      })
      .catch(() => {
        // Local copy stays; retry happens on next session change.
      });

    fetchOrMigrateProfile(guestDetails)
      .then((accountDetails) => {
        // The session may have changed while the request was in
        // flight; only apply if this account is still the handler.
        if (handledFor.current === accountUserId) {
          useDeliveryDetails
            .getState()
            .setAccountDetails(accountUserId, accountDetails);
        }
      })
      .catch(() => {
        // Allow a retry on the next session change/reload.
        if (handledFor.current === accountUserId) handledFor.current = null;
      });
  }, [isLoaded, isSignedIn, userId]);

  return null;
};

export default ProfileSync;
