import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/ui';
import { HelpContent } from '../public/Help';

export default function SellerHelp() {
  const { t } = useTranslation();
  return (
    <>
      <PageHeader title={t('help.title')} intro={t('help.sub')} introKey="help.sub" />
      <HelpContent big />
    </>
  );
}
