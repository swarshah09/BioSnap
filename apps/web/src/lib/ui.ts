import { create } from 'zustand';

// Tiny UI store so any page can open the language dialog / voice panel without prop drilling.
export const useUi = create<{
  langOpen: boolean;
  voiceOpen: boolean;
  setLang: (v: boolean) => void;
  setVoice: (v: boolean) => void;
}>((set) => ({
  langOpen: false,
  voiceOpen: false,
  setLang: (langOpen) => set({ langOpen }),
  setVoice: (voiceOpen) => set({ voiceOpen }),
}));
