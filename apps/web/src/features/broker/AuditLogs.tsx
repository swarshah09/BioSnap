import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Async } from '@/components/feedback';
import { PageHeader } from '@/components/ui';
import { DataTable, Pager } from '@/components/data';
import { useList } from '@/lib/hooks';
import { dateTime } from '@/lib/format';

export default function AuditLogs() {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const q = useList<any>(`/analytics/audit-logs?limit=25&page=${page}`);
  return (
    <>
      <PageHeader title={t('broker.nav.audit')} intro={t('broker.auditIntro')} speak={false} />
      <Async q={q} empty={(d) => !d.data.length}>
        {(d) => (
          <>
            <DataTable
              caption={t('broker.nav.audit')}
              rows={d.data}
              columns={[
                { key: 'd', header: t('seller.date'), render: (r) => dateTime(r.createdAt) },
                { key: 'a', header: t('broker.actor'), render: (r) => r.actor?.name ?? '-' },
                { key: 'x', header: t('broker.action'), render: (r) => <code>{r.action}</code> },
                { key: 'e', header: t('broker.entity'), render: (r) => r.entity, hideOnMobile: true },
                {
                  key: 'm',
                  header: t('broker.details'),
                  render: (r) => (
                    <code style={{ fontSize: 12 }}>{r.meta ? JSON.stringify(r.meta).slice(0, 90) : ''}</code>
                  ),
                  hideOnMobile: true,
                },
              ]}
            />
            <Pager page={page} total={d.meta?.total ?? 0} limit={25} onPage={setPage} />
          </>
        )}
      </Async>
    </>
  );
}
