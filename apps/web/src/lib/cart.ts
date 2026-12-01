import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface CartLine {
  productId: string;
  name: string;
  productType: string;
  pricePerTonnePaise: number;
  quantityKg: number;
  minOrderKg: number;
  hubName?: string;
}
interface Cart {
  lines: CartLine[];
  add: (l: CartLine) => void;
  setQty: (id: string, kg: number) => void;
  remove: (id: string) => void;
  clear: () => void;
}
export const useCart = create<Cart>()(
  persist(
    (set) => ({
      lines: [],
      add: (l) => set((s) => ({ lines: [...s.lines.filter((x) => x.productId !== l.productId), l] })),
      setQty: (id, kg) =>
        set((s) => ({ lines: s.lines.map((x) => (x.productId === id ? { ...x, quantityKg: kg } : x)) })),
      remove: (id) => set((s) => ({ lines: s.lines.filter((x) => x.productId !== id) })),
      clear: () => set({ lines: [] }),
    }),
    { name: 'biosnap-cart' },
  ),
);
