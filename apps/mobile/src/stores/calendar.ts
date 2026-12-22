import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/** grid = hour by hour time slots; cards = each day's events stacked in order of time. */
export type CalendarLayout = 'grid' | 'cards';

interface CalendarStore {
  layout: CalendarLayout;
  setLayout: (layout: CalendarLayout) => void;
}

/** Remembers on this phone how its owner likes to see the day and week views. */
export const useCalendarStore = create<CalendarStore>()(
  persist((set) => ({ layout: 'grid', setLayout: (layout) => set({ layout }) }), {
    name: 'kidlog-calendar',
    storage: createJSONStorage(() => AsyncStorage),
  }),
);
