import { Link, NavLink, Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Menu } from 'lucide-react';
import { useState } from 'react';
import { homeFor, useAuth } from '@/lib/auth';
import { Logo, LinkButton } from '@/components/ui';
import { ChromeOverlays, HeaderControls, NoticeSlot, SkipLink, useChrome } from './Chrome';
import s from './layout.module.scss';

export function PublicLayout() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const chrome = useChrome();
  const [menu, setMenu] = useState(false);
  const links = [
    ['/how-it-works', 'nav.howItWorks'],
    ['/marketplace', 'nav.marketplace'],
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
          </nav>
          <HeaderControls chrome={chrome} compact />
          {user ? (
            <LinkButton to={homeFor(user.role)} variant="primary">
              {t('nav.dashboard')}
            </LinkButton>
          ) : (
            <LinkButton to="/login" variant="secondary">
              {t('nav.login')}
            </LinkButton>
          )}
        </div>
      </header>
      <main id="main-content" tabIndex={-1}>
        <NoticeSlot />
        <Outlet />
      </main>
      <footer className={s.pubFooter}>
        <div className={s.pubInner}>
          <div>
            <Logo light />
            <p>{t('brand.tagline')}</p>
          </div>
          <nav aria-label={t('nav.footer')}>
            <Link to="/about">{t('nav.about')}</Link>
            <Link to="/help">{t('nav.help')}</Link>
            <Link to="/about#contact">{t('footer.contact')}</Link>
            <Link to="/about#privacy">{t('footer.privacy')}</Link>
            <Link to="/about#terms">{t('footer.terms')}</Link>
            <Link to="/demo">{t('nav.demo')}</Link>
          </nav>
          <div>
            <button type="button" className={s.footLang} onClick={() => chrome.setLang(true)}>
              {t('lang.change')}
            </button>
            <p className={s.small}>{t('footer.demoNote')}</p>
          </div>
        </div>
      </footer>
      <ChromeOverlays chrome={chrome} signedIn={!!user} />
    </div>
  );
}
