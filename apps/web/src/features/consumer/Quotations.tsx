import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { Async } from '@/components/feedback';
import { Button, Card, PageHeader, StatusBadge } from '@/components/ui';
import { DataTable } from '@/components/data';
import { useAct, useGet } from '@/lib/hooks';
import { api } from '@/lib/api';
import { date, money, weight } from '@/lib/format';
import { QuotationForm } from './QuotationForm';

export default function Quotations({ requirements = false }: { requirements?: boolean }) {
  const { t } = useTranslation();
  const [sp, setSp] = useSearchParams();
  const [open, setOpen] = useState(!!sp.get('new') || requirements);
  const q = useGet<any[]>(`/quotations${requirements ? '?type=REQUIREMENT' : ''}`);
  const respond = useAct(
    (v: { id: string; to: string }) => api.post(`/quotations/${v.id}/respond`, { to: v.to }),
    { success: 'common.saved' },
  );
  const rows = (d: any[]) => (requirements ? d : d.filter((x) => x.type !== 'REQUIREMENT'));
  return (
    <>
      <PageHeader
        title={requirements ? t('quote.requirementsTitle') : t('quote.title')}
        intro={requirements ? t('quote.requirementsIntro') : t('quote.intro')}
        actions={
          <Button icon={<Plus size={18} aria-hidden />} onClick={() => setOpen(!open)}>
            {requirements ? t('quote.newRequirement') : t('quote.new')}
          </Button>
        }
      />
      {open && (
        <Card>
          <QuotationForm
            fixedType={requirements ? 'REQUIREMENT' : undefined}
            initial={{
              type: sp.get('new') ?? undefined,
              product: sp.get('product') ?? undefined,
              qty: sp.get('qty') ?? undefined,
            }}
            onDone={() => {
              setOpen(false);
              setSp({});
            }}
          />
        </Card>
      )}
      <Async q={q} empty={(d) => !rows(d).length}>
        {(d) => (
          <DataTable
            caption={t('quote.title')}
            rows={rows(d)}
            columns={[
              { key: 'c', header: t('quote.ref'), render: (r) => r.code },
              { key: 't', header: t('quote.type'), render: (r) => t(`quote.types.${r.type}`) },
              {
                key: 'p',
                header: t('cart.product'),
                render: (r) => r.product?.name ?? (r.category ? t(`biomass.${r.category}`) : '-'),
                hideOnMobile: true,
              },
              {
                key: 'q',
                header: t('cart.qty'),
                render: (r) =>
                  `${weight(r.quantityKg)}${r.frequency !== 'ONE_TIME' ? ` · ${t(`quote.freq.${r.frequency}`)}` : ''}`,
              },
              { key: 'd', header: t('seller.date'), render: (r) => date(r.createdAt), hideOnMobile: true },
              { key: 's', header: t('seller.statusCol'), render: (r) => <StatusBadge status={r.status} /> },
              {
                key: 'a',
                header: t('quote.offer'),
                render: (r) =>
                  r.status === 'QUOTED' ? (
                    <span>
                      {money(r.quotedPricePerTonnePaise)}/t {r.brokerNote ? `· ${r.brokerNote}` : ''}
                      <br />
                      <Button
                        variant="secondary"
                        onClick={() => respond.mutate({ id: r._id, to: 'ACCEPTED' })}
                      >
                        {t('quote.accept')}
                      </Button>{' '}
                      <Button variant="ghost" onClick={() => respond.mutate({ id: r._id, to: 'REJECTED' })}>
                        {t('quote.decline')}
                      </Button>
                    </span>
                  ) : r.quotedPricePerTonnePaise ? (
                    `${money(r.quotedPricePerTonnePaise)}/t`
                  ) : (
                    '-'
                  ),
              },
            ]}
          />
        )}
      </Async>
    </>
  );
}
