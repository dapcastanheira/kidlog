import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface FamilyStore {
  activeFamilyId: string | null;
  setActiveFamilyId: (id: string | null) => void;
  /** Invite token opened from a link before the user signed in. */
  pendingInviteToken: string | null;
  setPendingInviteToken: (token: string | null) => void;
}

export const useFamilyStore = create<FamilyStore>()(
  persist(
    (set) => ({
      activeFamilyId: null,
      setActiveFamilyId: (activeFamilyId) => set({ activeFamilyId }),
      pendingInviteToken: null,
      setPendingInviteToken: (pendingInviteToken) => set({ pendingInviteToken }),
    }),
    { name: 'kidlog-family', storage: createJSONStorage(() => AsyncStorage) },
  ),
);
