import { useTranslation } from 'react-i18next';
import { SpeakButton } from '@/voice/components';
import s from './public.module.scss';

const TOPICS = ['scan', 'weight', 'price', 'pickup', 'payment', 'voice', 'language'] as const;

/** Plain-language help. Each answer has a speaker button so it can be listened to. Shared by public and seller help pages. */
export function HelpContent({ big = false }: { big?: boolean }) {
  const { t } = useTranslation();
  return (
    <div className={s.helpList} style={big ? { fontSize: '1.125rem' } : undefined}>
      {TOPICS.map((k) => (
        <details key={k}>
          <summary>{t(`help.topics.${k}.q`)}</summary>
          <p>
            {t(`help.topics.${k}.a`)} <SpeakButton k={`help.topics.${k}.a`} size="sm" />
          </p>
        </details>
      ))}
    </div>
  );
}

export default function Help() {
  const { t } = useTranslation();
  return (
    <div className={s.prose}>
      <h1>{t('help.title')}</h1>
      <p>{t('help.sub')}</p>
      <HelpContent />
    </div>
  );
}
