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

/** Stage label for any buyer order: bulk orders use the demand-driven lifecycle names, cart orders the older ones. */
export function orderStatusLabel(
  t: (k: string, o?: any) => string,
  o: { flow?: string; status: string; fulfilment?: string },
) {
  if (o.flow !== 'BULK_REQUEST')
    return t(`status.${o.status}`, { defaultValue: o.status.replace(/_/g, ' ').toLowerCase() });
  return o.status === 'READY' ? t(`bulk.status.READY_${o.fulfilment}`) : t(`bulk.status.${o.status}`);
}
