import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Camera, CircleHelp, Home, Leaf, Wallet } from 'lucide-react';
import { Logo, Modal, LinkButton, Button } from '@/components/ui';
import { VoiceNotice, SpeakButton } from '@/voice/components';
import { speakText } from '@/voice/speech';
import { ChromeOverlays, HeaderControls, SkipLink, useChrome } from './Chrome';
import s from './layout.module.scss';

/** Mobile-first seller shell: big bottom navigation (Home, Scan, My Waste, Earnings, Help) and a persistent "Help me" button. */
export function SellerLayout() {
  const { t, i18n } = useTranslation();
  const chrome = useChrome();
  const [help, setHelp] = useState(false);
  const nav = [
    ['/seller/dashboard', Home, 'nav.home'],
    ['/seller/scan', Camera, 'nav.scan'],
    ['/seller/listings', Leaf, 'nav.myWaste'],
    ['/seller/earnings', Wallet, 'nav.earnings'],
    ['/seller/help', CircleHelp, 'nav.help'],
  ] as const;
  const readPage = () =>
    speakText(
      (document.getElementById('main-content')?.innerText ?? '').replace(/\s+/g, ' ').slice(0, 2500),
      i18n.language,
    );
  return (
    <div className={s.sellerShell}>
      <SkipLink />
      <header className={s.sellerHeader}>
        <Link to="/seller/dashboard" aria-label="BioSnap">
          <Logo size={32} />
        </Link>
        <div className={s.headRight}>
          <button type="button" className={s.helpMe} onClick={() => setHelp(true)}>
            <CircleHelp size={20} aria-hidden /> {t('help.helpMe')}
          </button>
          <HeaderControls chrome={chrome} signedIn compact />
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className={s.sellerMain}>
        <VoiceNotice />
        <Outlet />
      </main>
      <nav className={s.bottomNav} aria-label={t('nav.main')}>
        {nav.map(([to, Icon, k]) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) => `${isActive ? s.on : ''} ${to === '/seller/scan' ? s.scanTab : ''}`}
          >
            <Icon size={to === '/seller/scan' ? 28 : 24} aria-hidden />
            <span>{t(k)}</span>
          </NavLink>
        ))}
      </nav>
      <Modal open={help} onClose={() => setHelp(false)} title={t('help.helpMe')}>
        <p>{t('help.helpIntro')}</p>
        <div className={s.helpList}>
          <Button size="lg" block onClick={readPage} icon={<span aria-hidden>🔊</span>}>
            {t('voice.readPage')}
          </Button>
          <LinkButton to="/seller/help" size="lg" variant="secondary" block onClick={() => setHelp(false)}>
            {t('help.openHelp')}
          </LinkButton>
          <Button
            size="lg"
            variant="secondary"
            block
            onClick={() => {
              setHelp(false);
              chrome.setVoice(true);
            }}
          >
            {t('voice.title')}
          </Button>
        </div>
        <p className={s.small}>{t('help.helplineDemo')}</p>
        <SpeakButton k="help.helpIntro" />
      </Modal>
      <ChromeOverlays chrome={chrome} signedIn />
    </div>
  );
}
