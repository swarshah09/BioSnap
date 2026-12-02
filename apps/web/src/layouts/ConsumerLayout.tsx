import { Link, NavLink, Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ShoppingCart } from 'lucide-react';
import { Logo } from '@/components/ui';
import { useCart } from '@/lib/cart';
import { useFeature } from '@/lib/features';
import { ChromeOverlays, HeaderControls, NoticeSlot, SkipLink, useChrome } from './Chrome';
import s from './layout.module.scss';

export function ConsumerLayout() {
  const { t } = useTranslation();
  const chrome = useChrome();
  const count = useCart((c) => c.lines.length);
  const marketplace = useFeature('listingMarketplace'); // old browse/cart/checkout flow: off by default
  const links = [
    ['/consumer/dashboard', 'nav.dashboard'],
    ['/consumer/orders/new', 'nav.placeOrder'],
    ...(marketplace ? ([['/consumer/marketplace', 'nav.marketplace']] as const) : []),
    ['/consumer/orders', 'nav.orders'],
    ['/consumer/quotations', 'nav.quotations'],
    ['/consumer/requirements', 'nav.requirements'],
    ['/consumer/pickup', 'nav.pickup'],
    ['/consumer/invoices', 'nav.invoices'],
    ['/consumer/profile', 'nav.profile'],
  ] as const;
  return (
    <div className={s.consumerShell}>
      <SkipLink />
      <header className={s.conHeader}>
        <div className={s.conInner}>
          <Link to="/consumer/dashboard" aria-label="BioSnap">
            <Logo size={32} />
          </Link>
          <nav className={s.conNav} aria-label={t('nav.main')}>
            {links.map(([to, k]) => (
              <NavLink key={to} to={to} end={to === '/consumer/orders'}>
                {t(k)}
              </NavLink>
            ))}
          </nav>
          {marketplace && (
            <Link to="/consumer/cart" className={s.cart} aria-label={t('nav.cart', { count })}>
              <ShoppingCart aria-hidden />
              {count > 0 && <span className={s.badge}>{count}</span>}
            </Link>
          )}
          <HeaderControls chrome={chrome} signedIn compact />
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className={s.conMain}>
        <NoticeSlot />
        <Outlet />
      </main>
      <ChromeOverlays chrome={chrome} signedIn />
    </div>
  );
}
