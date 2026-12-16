import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

import {
  emptyTasteProfile,
  recordTasteSignal,
  type TasteProduct,
  type TasteProfile,
  type TasteSignalKind,
} from "@/lib/taste-profile";

// Smart package 2: on-device taste profile. Guest-first by design —
// the profile never leaves this browser (localStorage), needs no
// account, and the shopper can clear it in one tap («امسح ذوقي» on
// the homepage section). Signed-in shoppers get the same device
// profile; nothing personal is sent to the server for this feature.

interface TasteProfileStore {
  profile: TasteProfile;
  record: (
    product: TasteProduct,
    kind: TasteSignalKind,
    options?: { size?: string | null; color?: string | null }
  ) => void;
  clear: () => void;
}

const useTasteProfile = create(
  persist<TasteProfileStore>(
    (set, get) => ({
      profile: emptyTasteProfile(),
      record: (product, kind, options) => {
        try {
          set({
            profile: recordTasteSignal(get().profile, product, kind, options),
          });
        } catch {
          // Taste learning must never break shopping.
        }
      },
      clear: () => set({ profile: emptyTasteProfile() }),
    }),
    {
      name: "taste-profile-storage",
      storage: createJSONStorage(() => localStorage),
    }
  )
);

export default useTasteProfile;
