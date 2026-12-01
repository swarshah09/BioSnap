import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Trash2 } from 'lucide-react';
import { Button, LinkButton, PageHeader, Card } from '@/components/ui';
import { EmptyState } from '@/components/feedback';
import { DataTable } from '@/components/data';
import { useCart } from '@/lib/cart';
import { money, weight } from '@/lib/format';

export default function Cart() {
  const { t } = useTranslation();
  const { lines, setQty, remove } = useCart();
  const nav = useNavigate();
  if (!lines.length)
    return (
      <>
        <PageHeader title={t('cart.title')} speak={false} />
        <EmptyState
          title={t('cart.empty')}
          text={t('cart.emptyText')}
          action={<LinkButton to="/consumer/marketplace">{t('nav.marketplace')}</LinkButton>}
        />
      </>
    );
  const total = lines.reduce((s, l) => s + Math.round((l.quantityKg / 1000) * l.pricePerTonnePaise), 0);
  return (
    <>
      <PageHeader title={t('cart.title')} intro={t('cart.intro')} />
      <DataTable
        caption={t('cart.title')}
        rows={lines.map((l) => ({ ...l, _id: l.productId }))}
        columns={[
          {
            key: 'n',
            header: t('cart.product'),
            render: (l) => <Link to={`/consumer/products/${l.productId}`}>{l.name}</Link>,
          },
          {
            key: 'q',
            header: t('cart.qty'),
            render: (l) => (
              <input
                aria-label={t('cart.qty')}
                type="number"
                min={l.minOrderKg}
                value={l.quantityKg}
                style={{ width: 110, minHeight: 44, padding: 6 }}
                onChange={(e) => setQty(l.productId, Number(e.target.value))}
              />
            ),
          },
          {
            key: 'p',
            header: t('market.pricePerTonne'),
            render: (l) => money(l.pricePerTonnePaise),
            align: 'end',
            hideOnMobile: true,
          },
          {
            key: 's',
            header: t('cart.subtotal'),
            render: (l) => <strong>{money(Math.round((l.quantityKg / 1000) * l.pricePerTonnePaise))}</strong>,
            align: 'end',
          },
          {
            key: 'x',
            header: '',
            render: (l) => (
              <Button
                variant="ghost"
                onClick={() => remove(l.productId)}
                aria-label={t('cart.remove')}
                icon={<Trash2 size={18} aria-hidden />}
              >
                {''}
              </Button>
            ),
          },
        ]}
      />
      <Card className="">
        <p>
          {t('cart.total', {
            amount: money(total),
            weight: weight(lines.reduce((s, l) => s + l.quantityKg, 0)),
          })}
        </p>
        <p>{t('cart.note')}</p>
        <Button
          size="lg"
          onClick={() => nav('/consumer/checkout')}
          disabled={lines.some((l) => l.quantityKg < l.minOrderKg)}
        >
          {t('cart.checkout')}
        </Button>
      </Card>
    </>
  );
}
