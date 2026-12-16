import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

import type { FitProfile } from "@/lib/fit-engine";

// Fit Engine phase: the shopper's saved fit profile («مقاسك مضمون»),
// mirroring the delivery-details pattern (hooks/use-delivery-details).
//
// - Guest: the profile lives in browser localStorage on this device
//   only, so product pages auto-recommend without any account.
// - Signed-in: the account row (FitProfile, /api/fit-profile) is the
//   source of truth; components/profile-sync.tsx migrates a guest
//   profile into an empty account on sign-in, then keeps this store
//   mirroring the account so recommendations are instant.
// - `ownerId` records whose profile this is: null = guest, otherwise
//   the Clerk user id. On sign-out the profile is cleared so one
//   account's body data never leaks into the guest slot (or the next
//   account) on a shared device. Body data is optional + deletable.

interface FitProfileStore {
  profile: FitProfile | null;
  ownerId: string | null;
  /** Save a guest profile on this device. */
  setGuestProfile: (profile: FitProfile | null) => void;
  /** Mirror the account's profile (after fetch/migration/save). */
  setAccountProfile: (userId: string, profile: FitProfile | null) => void;
  /** Drop account data back to an empty guest slot (sign-out). */
  clearForSignOut: () => void;
}

const useFitProfile = create(
  persist<FitProfileStore>(
    (set) => ({
      profile: null,
      ownerId: null,

      setGuestProfile: (profile) => set({ ownerId: null, profile }),

      setAccountProfile: (userId, profile) =>
        set({ ownerId: userId, profile }),

      clearForSignOut: () => set({ ownerId: null, profile: null }),
    }),
    {
      name: "fit-profile-storage",
      storage: createJSONStorage(() => localStorage),
    }
  )
);

export default useFitProfile;
