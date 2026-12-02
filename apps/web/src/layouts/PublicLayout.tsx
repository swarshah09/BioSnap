import { Link, NavLink, Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Boxes, Factory, Globe, Menu, ShieldCheck, Tractor, Warehouse } from 'lucide-react';
import { useState } from 'react';
import { Logo, LinkButton } from '@/components/ui';
import { useFeature } from '@/lib/features';
import { ChromeOverlays, HeaderControls, NoticeSlot, SkipLink, useChrome } from './Chrome';
import s from './layout.module.scss';

export function PublicLayout() {
  const { t } = useTranslation();
  const chrome = useChrome();
  const marketplace = useFeature('listingMarketplace');
  const [menu, setMenu] = useState(false);
  const links = [
    ['/how-it-works', 'nav.howItWorks'],
    ...(marketplace ? ([['/marketplace', 'nav.marketplace']] as const) : []),
    ['/impact', 'nav.impact'],
    ['/about', 'nav.about'],
    ['/demo', 'nav.demo'],
  ] as const;
  return (
    <div className={s.publicShell}>
      <SkipLink />
      <header className={s.pubHeader}>
        <div className={s.pubInner}>
          <Link to="/" aria-label="BioSnap Markets">
            <Logo />
          </Link>
          <button
            type="button"
            className={s.burger}
            onClick={() => setMenu(!menu)}
            aria-expanded={menu}
            aria-label={t('nav.menu')}
          >
            <Menu aria-hidden />
          </button>
          <nav className={`${s.pubNav} ${menu ? s.open : ''}`} aria-label={t('nav.main')}>
            {links.map(([to, k]) => (
              <NavLink key={to} to={to} onClick={() => setMenu(false)}>
                {t(k)}
              </NavLink>
            ))}
            <LinkButton
              to="/select-role"
              variant="primary"
              className={s.navCta}
              onClick={() => setMenu(false)}
            >
              {t('nav.openApp')}
            </LinkButton>
          </nav>
          <HeaderControls chrome={chrome} compact />
          <LinkButton to="/select-role" variant="primary" className={s.hdrCta}>
            {t('nav.openApp')}
          </LinkButton>
        </div>
      </header>
      <main id="main-content" tabIndex={-1}>
        <NoticeSlot />
        <Outlet />
      </main>
      <footer className={s.pubFooter}>
        <div className={s.footAccent} aria-hidden />
        <div className={s.footSteps}>
          <ul aria-label={t('footer.stepsLabel')}>
            {(
              [
                [Tractor, 'collect'],
                [Boxes, 'segregate'],
                [Warehouse, 'aggregate'],
                [Factory, 'supply'],
              ] as const
            ).map(([Icon, k], n) => (
              <li key={k}>
                <span className={s.stepIcon}>
                  <Icon size={20} aria-hidden />
                </span>
                {t(`footer.step.${k}`)}
                {n < 3 && <ArrowRight className={s.stepArrow} size={16} aria-hidden />}
              </li>
            ))}
          </ul>
        </div>
        <div className={`${s.pubInner} ${s.footGrid}`}>
          <div className={s.footBrand}>
            <Logo light />
            <p>{t('brand.tagline')}</p>
            <p className={s.footAbout}>{t('footer.about')}</p>
            <button type="button" className={s.footLang} onClick={() => chrome.setLang(true)}>
              <Globe size={18} aria-hidden /> {t('lang.change')}
            </button>
          </div>
          <nav aria-label={t('footer.explore')}>
            <h3>{t('footer.explore')}</h3>
            <Link to="/how-it-works">{t('nav.howItWorks')}</Link>
            {marketplace && <Link to="/marketplace">{t('nav.marketplace')}</Link>}
            <Link to="/impact">{t('nav.impact')}</Link>
            <Link to="/demo">{t('nav.demo')}</Link>
          </nav>
          <nav aria-label={t('footer.apps')}>
            <h3>{t('footer.apps')}</h3>
            <Link to="/seller/dashboard">
              <Tractor size={16} aria-hidden /> {t('footer.sell')}
            </Link>
            <Link to="/consumer/dashboard">
              <Factory size={16} aria-hidden /> {t('footer.buy')}
            </Link>
            <Link to="/broker/dashboard">
              <ShieldCheck size={16} aria-hidden /> {t('footer.admin')}
            </Link>
          </nav>
          <nav aria-label={t('nav.footer')}>
            <h3>{t('footer.company')}</h3>
            <Link to="/about">{t('nav.about')}</Link>
            <Link to="/help">{t('nav.help')}</Link>
            <Link to="/about#contact">{t('footer.contact')}</Link>
            <Link to="/about#privacy">{t('footer.privacy')}</Link>
            <Link to="/about#terms">{t('footer.terms')}</Link>
          </nav>
        </div>
        <div className={s.footBar}>
          <div className={s.pubInner}>
            <span>© {new Date().getFullYear()} BioSnap Markets</span>
            <span className={s.footDemo}>{t('footer.demoNote')}</span>
          </div>
        </div>
      </footer>
      <ChromeOverlays chrome={chrome} signedIn={false} />
    </div>
  );
}
