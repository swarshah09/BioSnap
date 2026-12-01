import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// Minimal global state: language / country / state and voice preferences. Server state lives in TanStack Query.
interface Prefs {
  language: string;
  country: string;
  region: string;
  setLanguage: (l: string) => void;
  setLocation: (country: string, region: string) => void;
  demoLiveAi: boolean; // "Live AI" vs "Demonstration" analysis toggle
  setLiveAi: (v: boolean) => void;
}
export const usePrefs = create<Prefs>()(
  persist(
    (set) => ({
      language: '',
      country: 'IN',
      region: 'RJ',
      demoLiveAi: false,
      setLanguage: (language) => set({ language }),
      setLocation: (country, region) => set({ country, region }),
      setLiveAi: (demoLiveAi) => set({ demoLiveAi }),
    }),
    { name: 'biosnap-prefs' },
  ),
);
