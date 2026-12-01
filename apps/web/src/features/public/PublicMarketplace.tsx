import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Notice } from '@/components/ui';
import { MarketplaceView } from '../consumer/Marketplace';

export default function PublicMarketplace() {
  const { t } = useTranslation();
  return (
    <div style={{ maxWidth: 1200, margin: '0 auto', padding: '28px var(--gutter)' }}>
      <Notice tone="info">
        {t('market.publicNote')} <Link to="/register?role=consumer">{t('market.register')}</Link>
      </Notice>
      <MarketplaceView base="/marketplace" publicMode />
    </div>
  );
}
