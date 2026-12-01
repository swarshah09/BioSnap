import { useTranslation } from 'react-i18next';
import { StatusBadge } from '@/components/ui';

export const PRODUCT_TYPES = ['RAW_BIOMASS', 'PELLET', 'BRIQUETTE', 'CBG_ENQUIRY'] as const;
export const productImg = (p: { productType: string; imageUrl?: string }) =>
  p.imageUrl ?? '/products/raw.png';
export const useMat = () => {
  const { t } = useTranslation();
  return (slug?: string) => (slug ? t(`biomass.${slug}`, { defaultValue: slug.replace(/_/g, ' ') }) : '-');
};
export const OrderStatusBadge = ({ status }: { status: string }) => <StatusBadge status={status} />;

/** Order lifecycle shown to buyers (Order placed -> ... -> Order completed). Branch depends on the chosen fulfilment. */
export const orderFlow = (fulfilment: 'SELF_PICKUP' | 'DELIVERY') =>
  [
    'PLACED',
    'CONFIRMED',
    'INVENTORY_RESERVED',
    'READY',
    fulfilment === 'DELIVERY' ? 'DISPATCHED' : 'PICKUP_SCHEDULED',
    'COMPLETED',
  ] as const;
