import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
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
} from 'lucide-react';
import { Logo } from '@/components/ui';
import { ChromeOverlays, HeaderControls, NoticeSlot, SkipLink, useChrome } from './Chrome';
import s from './layout.module.scss';

const GROUPS = [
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
      ['/broker/processing-batches', Factory, 'broker.nav.batches'],
      ['/broker/inventory', Warehouse, 'broker.nav.inventory'],
    ],
  ],
  [
    'broker.group.sales',
    [
      ['/broker/consumers', Boxes, 'broker.nav.consumers'],
      ['/broker/orders', ShoppingBag, 'broker.nav.orders'],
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
  return (
    <div className={`${s.brokerShell} ${collapsed ? s.collapsed : ''}`}>
      <SkipLink />
      <aside className={s.sidebar} aria-label={t('nav.main')}>
        <div className={s.sideTop}>
          <Logo light size={30} />
        </div>
        <nav>
          {GROUPS.map(([g, items]) => (
            <div key={g} className={s.group}>
              <p>{t(g)}</p>
              {items.map(([to, Icon, k]) => (
                <NavLink key={to} to={to} title={t(k)}>
                  <Icon size={20} aria-hidden />
                  <span>{t(k)}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
      </aside>
      <div className={s.brokerMain}>
        <header className={s.brokerBar}>
          <button
            type="button"
            className={s.ctrl}
            onClick={() => setCollapsed(!collapsed)}
            aria-pressed={collapsed}
            aria-label={t('broker.toggleSidebar')}
          >
            {collapsed ? <PanelLeftOpen size={20} aria-hidden /> : <PanelLeftClose size={20} aria-hidden />}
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
