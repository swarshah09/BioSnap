import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/ui';
import { ListingsTable } from './ListingsTable';

export default function Listings() {
  const { t } = useTranslation();
  return (
    <>
      <PageHeader title={t('broker.nav.listings')} intro={t('broker.listingsIntro')} speak={false} />
      <ListingsTable />
    </>
  );
}
