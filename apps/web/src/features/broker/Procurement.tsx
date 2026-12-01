import { useTranslation } from 'react-i18next';
import { Notice, PageHeader } from '@/components/ui';
import { ListingsTable } from './ListingsTable';

export default function Procurement() {
  const { t } = useTranslation();
  return (
    <>
      <PageHeader title={t('broker.nav.procurement')} intro={t('broker.procIntro')} speak={false} />
      <Notice tone="info">{t('broker.lockNote')}</Notice>
      <ListingsTable queue />
    </>
  );
}
