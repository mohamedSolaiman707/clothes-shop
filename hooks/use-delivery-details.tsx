import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

import type { DeliveryDetails } from "@/lib/delivery-details";

// Saved-address phase: the customer's saved delivery details
// («بياناتي»), mirroring the wishlist pattern (hooks/use-favorites).
//
// - Guest: details live in browser localStorage on this device
//   (zustand persist, same as cart/favorites), written after the
//   first successful order so the next checkout is prefilled.
// - Signed-in: the account row in the database is the source of
//   truth; components/profile-sync.tsx migrates guest details into
//   an empty account on sign-in, then keeps this store mirroring
//   the account so checkout prefill is instant.
// - `ownerId` records whose details these are: null = guest details,
//   otherwise the Clerk user id. On sign-out the details are cleared
//   so one account's name/phone/address never leak into the guest
//   slot (or the next account) on a shared device.

interface DeliveryDetailsStore {
  details: DeliveryDetails | null;
  ownerId: string | null;
  /** Save guest details on this device (after a successful order). */
  setGuestDetails: (details: DeliveryDetails) => void;
  /** Mirror the account's details (after fetch/migration/save). */
  setAccountDetails: (
    userId: string,
    details: DeliveryDetails | null
  ) => void;
  /** Drop account details back to an empty guest slot (sign-out). */
  clearForSignOut: () => void;
}

const useDeliveryDetails = create(
  persist<DeliveryDetailsStore>(
    (set) => ({
      details: null,
      ownerId: null,

      setGuestDetails: (details) => set({ ownerId: null, details }),

      setAccountDetails: (userId, details) =>
        set({ ownerId: userId, details }),

      clearForSignOut: () => set({ ownerId: null, details: null }),
    }),
    {
      name: "delivery-details-storage",
      storage: createJSONStorage(() => localStorage),
    }
  )
);

export default useDeliveryDetails;
