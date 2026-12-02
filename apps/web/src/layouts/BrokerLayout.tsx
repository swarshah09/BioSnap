import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Activity,
  BarChart3,
  Boxes,
  Building2,
  ClipboardList,
  Factory,
  FileClock,
  Gauge,
  Leaf,
  MapPinned,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  Settings,
  ShoppingBag,
  Tags,
  Truck,
  Users,
  Wallet,
  Wheat,
  Banknote,
  Warehouse,
  X,
} from 'lucide-react';
import { Logo } from '@/components/ui';
import { useFeatures } from '@/lib/features';
import type { FeatureKey } from '@biosnap/shared';
import { ChromeOverlays, HeaderControls, NoticeSlot, SkipLink, useChrome } from './Chrome';
import s from './layout.module.scss';

type NavItem = readonly [string, typeof Gauge, string, FeatureKey?];
const GROUPS: readonly (readonly [string, readonly NavItem[]])[] = [
  [
    'broker.group.overview',
    [
      ['/broker/dashboard', Gauge, 'broker.nav.dashboard'],
      ['/broker/analytics', BarChart3, 'broker.nav.analytics'],
      ['/broker/impact', Leaf, 'broker.nav.impact'],
    ],
  ],
  [
    'broker.group.supply',
    [
      ['/broker/sellers', Users, 'broker.nav.sellers'],
      ['/broker/listings', ClipboardList, 'broker.nav.listings'],
      ['/broker/procurement', Wheat, 'broker.nav.procurement'],
      ['/broker/market-prices', Tags, 'broker.nav.prices'],
    ],
  ],
  [
    'broker.group.logistics',
    [
      ['/broker/pickups', Truck, 'broker.nav.pickups'],
      ['/broker/logistics', MapPinned, 'broker.nav.logistics'],
      ['/broker/vehicles', Activity, 'broker.nav.vehicles'],
    ],
  ],
  [
    'broker.group.processing',
    [
      ['/broker/processing-hubs', Building2, 'broker.nav.hubs'],
      ['/broker/processing-batches', Factory, 'broker.nav.batches', 'manufacturing'],
      ['/broker/inventory', Warehouse, 'broker.nav.inventory'],
    ],
  ],
  [
    'broker.group.sales',
    [
      ['/broker/consumers', Boxes, 'broker.nav.consumers'],
      ['/broker/bulk-orders', ClipboardList, 'broker.nav.bulkOrders'],
      ['/broker/orders', ShoppingBag, 'broker.nav.orders', 'listingMarketplace'],
    ],
  ],
  [
    'broker.group.money',
    [
      ['/broker/payments', Wallet, 'broker.nav.payments'],
      ['/broker/finance', Banknote, 'broker.nav.finance'],
    ],
  ],
  [
    'broker.group.system',
    [
      ['/broker/settings', Settings, 'broker.nav.settings'],
      ['/broker/audit-logs', FileClock, 'broker.nav.audit'],
    ],
  ],
] as const;

export function BrokerLayout() {
  const { t } = useTranslation();
  const chrome = useChrome();
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false); // off-canvas menu on phones and small tablets
  const { pathname } = useLocation();
  useEffect(() => setDrawer(false), [pathname]);
  const toggleMenu = () =>
    window.matchMedia('(max-width: 900px)').matches ? setDrawer((d) => !d) : setCollapsed((c) => !c);
  const { flags } = useFeatures();
  return (
    <div className={`${s.brokerShell} ${collapsed ? s.collapsed : ''} ${drawer ? s.drawerOpen : ''}`}>
      <SkipLink />
      <aside className={s.sidebar} aria-label={t('nav.main')}>
        <div className={s.sideTop}>
          <Logo light size={30} />
        </div>
        <nav>
          {GROUPS.map(([g, all]) => {
            const items = all.filter(([, , , flag]) => !flag || flags[flag]); // switched-off features leave the menu
            return (
              <div key={g} className={s.group}>
                <p>{t(g)}</p>
                {items.map(([to, Icon, k]) => (
                  <NavLink key={to} to={to} title={t(k)}>
                    <Icon size={20} aria-hidden />
                    <span>{t(k)}</span>
                  </NavLink>
                ))}
              </div>
            );
          })}
        </nav>
      </aside>
      {drawer && (
        <button
          type="button"
          className={s.scrim}
          aria-label={t('broker.toggleSidebar')}
          onClick={() => setDrawer(false)}
        />
      )}
      <div className={s.brokerMain}>
        <header className={s.brokerBar}>
          <button
            type="button"
            className={s.ctrl}
            onClick={toggleMenu}
            aria-pressed={drawer || collapsed}
            aria-label={t('broker.toggleSidebar')}
          >
            <span className={s.dIcon}>
              {collapsed ? <PanelLeftOpen size={20} aria-hidden /> : <PanelLeftClose size={20} aria-hidden />}
            </span>
            <span className={s.mIcon}>
              {drawer ? <X size={22} aria-hidden /> : <Menu size={22} aria-hidden />}
            </span>
          </button>
          <span className={s.barTitle}>
            <Receipt size={16} aria-hidden /> {t('broker.demoBar')}
          </span>
          <HeaderControls chrome={chrome} signedIn />
        </header>
        <main id="main-content" tabIndex={-1} className={s.brokerContent}>
          <NoticeSlot />
          <Outlet />
        </main>
      </div>
      <ChromeOverlays chrome={chrome} signedIn />
    </div>
  );
}
